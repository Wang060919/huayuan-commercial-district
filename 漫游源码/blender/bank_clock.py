"""Remove the named legacy mass and only those batched faces generated specifically for its Overture id.
The immutable face inventory was rebuilt from the original two generators against the clean V2 geometry.
Public paving, tree pits, parked bicycles and adjacent buildings are deliberately kept as existing context.
"""
import base64
import bmesh
import bpy
import collections
import hashlib
import json
import struct
import zlib

BANK_ID='9366204d-d0de-4873-8069-c808887afa03'
OLD_NAME='街区建筑 · 9366204d'

def bank_face_hash(mesh,face):
    coords=sorted(tuple(round(float(n)*1000) for n in mesh.vertices[i].co) for i in face.vertices)
    data=b''.join(struct.pack('<iii',*point) for point in coords)
    return hashlib.blake2s(data,digest_size=8).hexdigest()

def remove_batch_faces(encoded, bounds):
    xmin, xmax, ymin, ymax = bounds
    inventory=json.loads(zlib.decompress(base64.b85decode(encoded)))
    removal={}
    for name,wanted in inventory.items():
        obj=bpy.data.objects[name]
        required=collections.Counter(wanted)
        found=collections.Counter()
        indices=[]
        for f in obj.data.polygons:
            probe=obj.data.vertices[f.vertices[0]].co
            if not xmin < probe.x < xmax or not ymin < probe.y < ymax:
                continue
            key=bank_face_hash(obj.data,f)
            if key in required:
                found[key]+=1
                indices.append(f.index)
        if found!=required:
            raise ValueError((name,'face inventory mismatch',required-found,found-required))
        removal[obj]=indices
    # Complete all ownership checks before touching a mesh.
    for obj,indices in removal.items():
        mesh=obj.data
        if mesh.users!=1:raise ValueError('Unexpected shared geometry: '+obj.name)
    for obj,indices in removal.items():
        mesh=obj.data
        bm=bmesh.new();bm.from_mesh(mesh);bm.faces.ensure_lookup_table()
        removed=[bm.faces[i] for i in indices]
        bmesh.ops.delete(bm,geom=removed,context='FACES')
        bm.to_mesh(mesh);bm.free();mesh.update()
    return sum(map(len, removal.values()))

def clear_neighbour():
    scene = bpy.context.scene
    if scene.get('bank_ddab2391_cleared'):
        return
    obj = bpy.data.objects['街区建筑 · ddab2391']
    if obj.get('overture_id') != 'ddab2391-f19b-4d78-b7ba-3dcd2b529257':
        raise ValueError('Unexpected southeast neighbour identity')
    xs, ys, _ = zip(*(v.co for v in obj.data.vertices))
    bounds = (min(xs)-8, max(xs)+8, min(ys)-8, max(ys)+8)
    count = remove_batch_faces(NEIGHBOUR_INVENTORY, bounds)
    bpy.data.objects.remove(obj, do_unlink=True)
    scene['bank_ddab2391_cleared'] = True
    print('BANK_NEIGHBOUR_CLEARED', count, flush=True)

NEIGHBOUR_INVENTORY = 'c-ozu>kh8lRo8EY^s|ZceDFg2V*D_VH(^Xb<YWmI8e5<iqoRTebOTasfhJx{*V=pCg}?up%Mh?JwxwmS{jT@$JadlmKa4Tv^UuEa;n%<Y@sIz<&;76O|J;W!zW(XE|KY=T{`|wg{?#A<<!^lW-Zy^y*Wdi~E8qCJfB17>{rhi!`1K$B<EXcN`R{)8<*)tWm%s46FMsE+KmDig@sY3nqkr<X<?<}ehgn>&GnKFXgRhkwlaI5;vg4jT@zNaLd6!bCxw@3~Qt8{ZUEQf}w=o?r)iP_{W5*LuF7fbEisx3}LaAf*T{bWInBzEmxYAs|S??+}$F<w>ai>sP&<9uD>#kMO9l0J|*SIwVzkI4AUw)pK_Rb~k-STd!r>d7yYm0BM@zz_?srveH*70etc-pG(9{Xsw_O@q>HP)r?x_#W3R%ms{J{vEcG;Ud`x6sQyW$L9q;!OT>F(rklOZBCk9DPo?wy~2f&S_~@zs5eP)~S2EzP9YvOxyYXK6u<LEXzpuhPj<CVjfp!3bW;Mw|BY-H+ozp#1W#4{pjllYrvxF4JUIGx`@#ozwTq5Yh|xXWm{b8Z0&MoRr^K0KD6M+*nC@B+O#vuy`_4$$H~j<r9S%%{*-Xznyy5>D~!E)U!J>#aK_jE=|A}CBk-$lewXn3@LT`=tH1f5eB{gTd`l7N@4o&_R^1IYbMR}q-?rl2l?#Y%PFud2;~uNABV}!E>#D3>Ev=NjQ;+v&x~7lc|AK4!^v&<`wokwEo4TN}Lch_UQ;H)!^iwkv=ZQ!=qvmw9l$R)Dokm~&rWaJV`*tILzVoDXwUoE+dM=k3TVe%=#YXnEhS}?CtyhbUltbw`#dPC2P9H3>kZNni>VwavYgLHN6Uqvy%vGnhCC29N>VBMZdkVU)MJgrVCJEM8nU*-)E38{xCFecY&$Liq{^1Y4`ra@8_%DC>@!$U7({KI9&ug`AZM)r>+F@z7u6)eh2U~aZy^dVbOCd(jTc<CFYsz+iv5ngNBuh`}x<5btZFj}q3Ea?*MRhF2_vueM{I~y1SI(t=_~Q3I{KnS_J6&_hJC#;Po35Vyk|5szEM-z<a52in+}sJPrC56!%eE=zzDYb+NR|k6=v{oOh8@ZXH;kd1ZE5k*+9S6bdefZ+ek!Nr19x$+w|re->8y*NS)R`;$Y$gXvE@__8LxNM!$qVS#^NupSNL4MI)G8@b^@t+Ap{qbrcds=a9KKiaL+)N?9$dsxhRHfE49zVCKbYOXT!=3B%LYnFTv}(di9ym89h{|eGra71qb9RL>d988ycjBUtoN@DWqX&!@m|Xw765+E?Ppjftv*|krRIIYnh#L=F&3Z&~Mjur9qV5O<K6K>(Wah-Imv00RWrDu70N2;iEF$B<s$yKnpp{7-J4+)@0W;%b8%p(Jk@~`o)><%Ft5mcP?*<M8J*9b#$MIEZugPfeYumPOLXL%dOd#AHY9Y4DPzW8+%{=*KdFL{cnBzy?^=RAO3}6?~8x&>Dzz)>9_y<!(V^#|HZq&bRKIvCHd`ki^ZiFc5$<l^wSnKI`*?9zu=R0qO-s$VF3;!5ra2d5Q+wOkGqxQVtRNT^Eq?%bP4vZcO~z66NFb*?(1s*`G&rIh343yc%u<Es2bV(9@=tFA6$JxNwu*7J*`<S><4J$>vU~)Xx7MoRYy`m>%F`EQYbZ|B4y|dk#OznJJ1BhZ^A!W+Pj>IOqd4r9CI4B<}^-(Z&>^A_-$kYl0X$V0+QJl2ZAC!cLs0f(Kfcz-56Ji&GuPH<XW^gb?~;-E$l1dbpX*qu#(UE#o!4SU_2oimTwkubCtonM(0Oc*W&PlNEL(ytdrNV8$z&@OE?25yePu<HNcY>MBww$kYlq$VUF8??GY?`)9kyk{{S4|aP_V;Jq)J^KCqA5ri=)|2xT|2_*(Q9$T33}B-`?3*rpLA0fdQThu#hI4|qTF8Egp&UcDj5B*6%`nVScGO;W`>(R6@Qk59ziiIPFY!4z@TIxIQXR5Gp>5IXiQvNfS=TD>G_?M7mS_#jwYD+sl20_T<hf{k{XbJcE$h|MLiJ<0LA_O6{8h;VLVp}`s5&_W<xa5TAA;~2Ws%fA4h{hoNa{b00$DypGgcLRuNzX+-Ly;=oKmbdT9i_r8Q5ZWOCoBG8Aq(-ndj*IvjFAC#?z!w5B`)FE>=#3$+aYh2pb@gj?$>nl~A8A<RDCGvC2(p9chZdTEsF&@nBI;pswjHF5ureIqPEc9}KEM3gTzSgNa4*iDJLEE>17Hm>(W!nWM`~QC(cXoSET<yXBJZgt#<__-dcJuC*PagO4VvN?%0~M3@u*_}&iuc98W3vYvd-Cj4x^(fiC9z16Vl-&rCJ=uOqU?fE#5Y7nMYR-E1vBS*W?EHm27eN+XxM@G;qBx!nFt$9)$mN=zdEDq#az)*F*-*V+h~^npohzea}VlHGwhDVl}QAfmjUzQs{eipd1ZulAYM#uaV(>)$W4H|Kz!zjou-Ck}dQe7rw3vx|n7&zMnCZjMovmrx;E^luDOPHa5hrX_VZ0Y9S9~c8ystVI&F!8PP33pdkQJ75QKGp(T$()Yd{t6&Sy#XTP6{Z@38d<`Tp}lWxcX^$sYizTV@qx35RikAOhoM(25H#g&Z)k^srcu0F<zEbpv8Y7iRGyLO&)dcYD?g&Gw1=*2BXUBMFAP)k^ecW&o^sl=20;zsHB+RO1CaiB2ihJ(nh1vNLbC4?n02M~cTYnNi&;o#%8@PHUD!<;&NzB7P3HN<NSLr!@l)w*Nm!<8vaAm0p)cflQqVyS>P8t@e>)5kH<0aOFpcr)%Rn@9sKunA-3jB3mKiSUc6CX=cMgY6;^+6Ti2$7jq@FxVdRI=Rn#&&jq!Y_ubXA$XjTH!nHMLOEoG1e()TGkX9%5@CVpAf}}icuE4d!haz?T^Bsw5ZD6C<hc#KYq9VJS5k<*`1H|);*eT?gVWud07hbK8P-HSr(KLPxs47sDr;N+?5ed89wvAAW|M{2L9B7g9NlH%i-foiB6U3wE~Y2j01{jTTimKS=(|$JRA+1lDqx4Jt-aWMSR5(Hrgyt~v2K&4IBAY(Xaa2zabY<ijxW#$i9M*S_iN;PjHDOu=)<{<*l30(#|?ND$^z>~wD8SDn%q!8<%DcntHFc>a~8RheI~!y1Q=!abCJN&;E}bG{Y<rJrA;#h_6yj^wRS<7Ato|9kwZ21*dIThjdcyAY=fBHOPE{Wd5lVNH5sHe@q=5eJmJ%?RUszKjeu1C<m?~7Af8=7q7eh&ym2i_24S7!5fPR!*osXGcob)ald_>4*j@;@(UuH>0Ss_A+(d?<;X^V}lcCiH`=jx~LlcA#mK*vwta#Ed4hU`|GFW;!<zyy+rStHVY6`>RKF7miHuPf$CoI!8@*=i^>R9WpC&`e&?xOf=oOMhS?npV=jSY%lDAu&R>u1Ecu{G?0X-sm^cOM8{!X=r;tk87Dc!0*>wr;zTUKfldL(}RO(FpB@j{pe+%WdxpNNkpM;g49ys;?)cKqc|ZFd?RwP=K*YoVE#Q>bnAF1>)^e6A5gyedN9|p%n+rl^Ay*>&e4_OhTGin6T&-#e4@o9Ea_mIl=Py937+&^(joosNiQr;vpZ5GNBf%znc}rT#xW)0C>qLE~=uMEG7t#RM-zJ8X;>Q1An*)I|7eixK`CbpXKS<h#f#_y@Wl^sG|axb|CZG+Ve9+Jq+Ch^j2!93n_`(D&oK=hhvFsrpj3kCv5_$wptS27O{BDD<WVzIfLm&LJ~bM?m-AVHf!4eDcul@eDGIYNmZ<*<*;JBiWB4}oGDQeHn3BmYy{R*$P3qtQ)ozK7Q^hrsS``-GvN<8w0A?89yt4u%G=cA7=@hbg=NHLn1{iaL{tb46=ktaJrXUmgj_Kc)v=DY5@>c5^nj7E#pZMma;1B0AHbB%53@hSAEd{-Dtgm&PFRUGBut}wj7+*<P9q63PwWOTWJD804onML!Ax12fGFB~w|t=^1*WtHxuH51kZ8Y%2;?U-G}aX-imyVloB@vaxV8~k6nwV1Bnp5;Gb|7-1_r%ay+^Vb%B9<*K;y^`KG$3``MKp#k)D=Tm^%dy(IgLUAH>y*;D)=Z517y;B=dk|ph8IAKonwJ-1#IZbM>aIxWx$O@J=Yv!~+SiF9shE2(1}T^ea~5>U@*?$fn%UaAC0aNPoP)Ub+`r=LV-Atr_XCgGdnK_ZEks*Q$af<SHS*7FP5c781N*_`L;I*_PV_W$ID0=$E;+C9>CB@aQ3+6QgNz{^^c$<WS~~%Suqukv&444#}Kol-Y1ONc@7#9J!bc+##Y<kkvwEdr72(phXq%F3Z}QHUPA$xVOD@zpG%SN{lMoVh{DfbD?W)2dYN98s_+9S}Vxl4P)fyx@x$176(~Xi=2V9L?06m2%V+x>fYZ{*e({=y~?6rxbmH<E48VLU|Mcq)S;OScDC~@IFOCiL<S_spPs0}k!O~RAShNN*%6mJr*6m*ugRcxcP<qF6OZcHdWrSLN(T9tG0YF4T}f8*)I6$PJxGhA2-t(TeX_WZc<_0v$~pT4qfD~#pa{X)N(veCc{05dzaS4uWF(zuTbS*H683DZrDy?o5tvxG%l}zf4*5kep(gUE+lqH-AKp=+52&g=Iw_q*CSeKc<1M~GuZ=i4tCKR#+d_9E?u>>2cf6r5q<~K7XsuKsUGp#n%9)t5%vI-QUoY}Ra&7;A>HzH6mi%ps;AZi~widQ>Ifsh%hJ_g%L^^`Kt^l5v+wct+n;ilk9c=G%7#qBEP$IQ%l*vy6yztH0b66FtC>))OGV`Nb0JH`WvFKcA4@8HBiOaF6w6wU7`??3BPkfFr%^7$2en=>U7w(g*wK^j#G<sJpQxc$?^r;8}R_k7zs1-XGz6c8{RlaVuFd-%e1|JgV^<kWbm?HU9+&L9jWUZA{RLX8BVW8B$KB05a17xi%s5Nsk?h>Ild<-a}S3bv^09-_A0fekp?mQ{%Lso_2WLs6V$H9zaS4dT71($gcH6TESKwPu<!s!w2rO46{{pLk4bQ(Nxm@k=Y1jgOxQBDTTu_Z46GN!o+1XxFluN4nT>^9^V?qda55H~ZC@c>;g-x0VEkQOD6T|A~9^Wfh)e2Y9}gRN8x*TNE9IX94;!6Q*h*tX`%=*_H1-7Dheqq-;Ki9lEp>W>)?0MzYW*j4;E3)GP-$HKSzOwx`6m7s3MdZui4Xrn?aePuHlFna}Vcr`-1+x*Zh@j_u;O)cyBbyA00yYMUEw3ZPo(8UgI6u>_AuB9$Tt#FV~-tKWALLzDA#jPh<_<}X<0217Ez1KnxQ9aNv&~#^K4HPh|i1E!<1Gd&LngQ0rr>zxLYA`>vs;HJ*Enz?R+a2;T;m!F0eq|YfjU<4F<(#YW2_%4(?Z780s!Vn+&nidRLQu#^Iv*G6aVV1jVi<_FSVK5KHa>bDbH9ic)(a#L5%@7`!Ut`HTbS%iy@rLWsq2T;8V)~bWi0ltP27QRsA=!YD@Qi(iF<P5b}M6%I%h%bu$pS;W;`*+33qj1{{Cbq7=b@3f-@-CS?v*llvU+};rFp1&oXJz5vHdq(ycJ>RbxilodT-Y*JWgj)O>B3w70_9?#PvhDz3qSk`_5NCP%&>GUu3+4rfPza(hQ&9ut%-A7Tl~t-4;ZeniYFVMElc;|NbG0@iZ|KYfOC^EI|28CK~k*&c7fR2<;TddZ=N=pQKHVR4N3mB5BteRbhCw|Q{hXf8m->JFcg{}BEe_7dL@EhLt9EE8J*efHVQFD?-3)eAQ!rtY~=w#7sZ!4ATD@L$E-VD2R10YN|R9m2P-zn&!pv@5DFZ!5#+fl6l$N+=1fke;+A%89~Lz$24U>^uppa78KxL%F72$4TC$4DFaPz%#N~@uHlFWM_I6VLSs01nW!m+e%=TQ<&3))ori3g60H%RARuT94liTIUL9mGx&ORq{YP|6ukAS*<4ed2<oNUti$1Tlj-jC#lKqTDw+*!tFS*&?H?h3dJPF@^>%JFRC5&4Kw0t%7YTPfuqs4hLkpq<w>2FJMvUYcdkl8nbPgJHc90w`7;xRz^-pJGf4GOP{<_tp)wD$qY-o>7HvztDQF#R-C2_3Jikt--V}eax*{0=o0&t`NQU@!Z2+Vs1HR3Q3_*laUk``PghZZDYV+?FY0K70o17Yket++STyf4wa;S3berj9%BaBW$b4XfvXG&SROk5qsKfB<jBC7gENFdC+fh+Sj@sK~Dx{VD`AhF@e?t%(re(|%(B!Roa>OhT3*l9QA<hIm_rvcj{=1EibZ@h|Qn^1Q56?+wXol9+`cC&?EcY!~N<S~!2_^yV^9Ik&M^cWL0joHQt>1ypN^Yh9M282-igUp39INq#~JyUF_+mliBxFd~3Qjm3<tA$dXW#Mvb%kt9|CbufO<2)WWgsP(zX+rp9!<W{pm2N#K5)?A6CtqC`XoZEznc0<Ysy#!Ig6Cft(GDmo`6gkYJ;_A5IRx|I8J7#wpIt?k(U&AZqt|5R6o4lS5@yyR7fOa3RH6t6ZF6B*lfo%Z8U!d1;3y8VS>(<)u$f(n=kLs2_uK@F7%i+m!Upr;0U49*sFe4DG5!dlFPHls*S{%lrY%s|$LnAaYxzaT?1Ehe^u)0+O`LR$C_Zlhy0?gs>h|*68uF#dZx~`d^p%JGp>N#mFNaeS-YlDoocAdX&$T{=+z;;`kXJZlk99WK)hb{CN#j$wcz=9pEsKgDS!Ix`E!pu}!=tJ#byax{ceCF*ASCttK#vT9vv$ktL{q~=I_{R4>e*cR%t@7n>{P4@)`bBkY1M<nwB)RGljQdqG528OQi^iicbbX(^?(y~cSfw0!BO3IGHMLMbSKVX83nG;>y2uJMh?P7stC<}CJZnTACa6aZ4bsU5B5;cstHSNq@@5w<iVSJvQ|jn+OFvkx69Xl0!X+ETT)wDuG{i2K1bj##r&;iZkl?n`27X@oz}L@(x3d|jS=gfumTJbys5Ni({qih`NU^ehk$Ae5+wp`zHM@vugK2RYXrZ3$CASnyr((>wcPp_^93{)@SL@)GRajLeO^#oe7D(0_ALA0bWoEJuCN>0vK2FDyMZ&OH_xEBr&OE>c?g8SpW&;MssXG*5tvAjf&xc2a!;&iNx~@wAV|Y(EsHbaPFyc4Kc>qqi7^?*}pEcHkBFoe2WWGt>Au5o+I4|u`3r#atP*FeL8C>DdHv2)2s=)S2v*9HEeADn{U283YFn|rW2VJSPW`xoaVDJ?;4qfe+q_9HAu!CaN$UFz4$bl&VUX&F186*EEj6#898sZQ-f%0aDi8M%QDtHEz`&`<_iOh}H-MhR_lQa(^ExHk*TaymRLl_1FImp`i3W!B<IwZ_WH<|!%8fM`jY;$_jG>z-GSPEm-U-KNO^m}MLZ!Y%CssIiRikf5t*$#sQ9L-J{oyAqS`4j+@fEI#)+qvBg_-Sw<_Hx#wrjBVe)Sw~|+gT9$)3kOicLD(pO}9;uRVQsyFG6dMY0CGK7n%pq-OOMYLDtQQ&qfwtA`Olk8+?Xh8bA+b9>{>xeNPeh8(ueUz*XdZFR<!-NElSHINs}3u=UzhkA$%DAO1L|g+OH%eI*RsMI>3piqJ*pfXL9^bK5hErb_ORC<f0gzm)iNEQ{-NTj**)qB~X!ONNU#U8N}q#p6sQ#%nchvdPB=ob+%Fm4-By)CuSeZ`(@T7-8{}5OaQ+1O(Yo{L))pFm8Mdl66$m8o=LMXrRLSKGms(SU-QTA@zDg+mH0LBR=VtW+ku-SXqrMCruC{VYyyYOsx+ORp90(abdeXQk-!G&qX!jIvT(19kA{hJvUy{0yoPKWQT9q{Yk*at&T<#4!9v3MF-HkB|MadBS2si{0YUI!M^F>WfQQ)9nB&@z!U#yo$?F~Pwo)W<C3*N$?>atJDi7SH1mLqpZ#R8c&i*??bJ5!MlGTxSw)K+$9;hXVgs30s{&+%%Hd72q;<Xua#kND<9tisCQa2~j7t++faI|G1EfJ{vYp2Vwcc#VDqe}dfFvNUOy;_Z_`t(z3J#vI@)T@Cu8qW3L}NWtLdGgWT$pgPcL63v-bj}qw@r{$nJhAj%#(wC<h3+sH}X7Vc`NZ&&GMqy)Lmq2t%!wi%D6w-+!Dr{*Rb+Wmtjx>TEAfQqewhNS)Z>A<ckL9eAe8K%^xJsGE|h|QPaTWk;WHQ)7tXoF}(^*hz<Mh)pl=hl8_+M%-AIY>eJehDD@GqFpDOFt~H-3?qN)MmYGZ?0P&cNw1g&@UgIDD6Nj(4I(&y!6r?{Zs0LgiGal4pI>3oq*Tx@O^&Zktl^Mc;!;+N-;Yf|^EcCex$I5y9u9)MhH^PFy-h(<fTrUd4-4}%yB$Qf-gzW2qlf~J}Tv6S{H@V^^wIhBQWNr1;d|+q?`f8Rd8BuuXTdEgaW0hVZ7{LTOjnX_I@<wqkL5UG*{0+*lS&dBUJZgG%L;ur85aC#d6WujoU99zwoksql@Xu^}J{2APoa!jVBFr@5fU{17(Lgn98!gE<A?h)rO-)^!s8NZq=At1oA}qc(?;*T2nt?ovHu56ppVaXfxPWcJ)Zu6BGQJ5wd}4Tq2^4zJ5jc+4<-@w*;i^O~{>5O3q#)zLJ)~m2)?bM#FJLVWx(lVLcX8PogJ+2b^yc3*({8<Fm`*(>8xjOL;gYTS48FqZ-;1;&Y4O`o!!Zy=o5flc`N*2FUf&1Sp3$?)r@jJpO`>_P0yqq1V?8*Sik|@1OV^<I>poVbSgP##jb<KdQH-#gY5_aL!XQHnq-i=}6zdM5q{yDae?0Ef1_V}c5<oCtU_stWkU5yFg+!~L6`DgswGMyP4a?h%7@1L^Gi;f+j=jwpBLOvFg`IS-BI=}_=dO@2O!pbT@>ys!FnG;ulNgQ=mFT?~c>gNM$ROlR0e8WnVlx)oOD;R&WR3O;)PtxbJfddAZm~p$iZ>)sOVy;M%`#|=O2uNRC;;(Bb7Cr11C6ouXN4U3K7;Dkto;5wAP|8&q){f=hxK&vBV7$-_6_*4dM<{eqi2xiD-u=hoe-G5WZVMm;a}CnuL@0Vhp}=`11yv}_e0_l^v(LPTV<OGH5{M>LN|3xtg%3lBi_dLv8tBT*h%o8&AL`+R_6mJl#iwc@;mYX*_JgmHBt;Qcgf{U_6$k8lZ_W|5%^?1*=>NqN+j!SwFeibyiKbEp0c{i@(2+Gh4nE2w?hadRts`??ZFHBX7%_os{M85+*pJ_$#}{@N?1v0Ijn-pJr#_y_Mit~{U(LoU7yF<f~EyJprb(&%Z`-8Ub3U7sMTweEBNljj}yCiWdpw8WqlpUTTpL?_YsXso*Ye}e4gx_heT;}o&alSQ&t4+9taNrZsKj`+ca!5dd#<sg|J!_R-=xKV6;ZR4QEX5V`O4rtGnsmBpHjBJDBX_(}iGtP{A9T7=V+t^tkDAG)+o|<_8K1b%RBM7shrr(NEB<mfayT3U<!67Vc=8a2=3A7_Z-{mL|WZqGGi$*#M?PREgm=Cu=1*;W4HYm5ZtPJe{KocIMkzFssV3Geeaqw^Y9~h5-XR^g&K;2*O4}i}t;R1RX>2#X#Yrm^GIi$i8C*p1|E~WXZA9I5t*KBuz3GS35LDXD&LgEvn=Oi9$0O2qb8p<kPH@Ggd%N4(vX6T+eu8Jp_Pix!hxuQg~Vp1VyMgr1E`bMg$Z<CTMpM#_LE24Oq6w+Om>%%!DYj>aJIG9^36uxhPf;_l=LSddON+`ZcIvps{0PzJNHwI2C?)`ZrpFlf?Eo)lHse;!07{8NyfV)OKjzqyfr-F#|$gAvmknxq=nJx2bKf(pAnHFy}XtH6#Zy0^@MsfI>0P2SIPonmV<gUU`bh>|h^!xyDnXgN$Ciq|F=0n<a&p&&IlO$pM{VFoXkUmq^?IM;h=UhQrDZ!-%SXqb1Y1?YU0WBj4{o&lVvz178mdy;)LZyvlR~^ElM=wu&fPu0#F{d%BHl7pYT}-Qm>mT+^Mi)CRjucga6vQ9iR>frA0$H%;EOq-{lc{`5xUR7TTOAJVL8aLibt<Edm!d>hX!lE-Kj`~@+7ybZ@jOtjA3saH~ceDlTK1~|6P8=W^@2yqa$0Z52wUi*6Z#Z}i4?a9C65jXGAuXTd4+@=&(Z74v$ROA6L3`9k;0}X<EKgG7TDQqA^oFWEkywY>!4+-VKl^x^S1^I)H&<R4ZTjW3`O?C<Oi$Jz%6G9ohf%d&1#VS6|YtF2()kuifw_XQjr)Yx6B|Oa-08>?G?1tvE#@okK)hj<hjdP|k5ltXf^LEzh^}xf5JFG>JgORUFlh1{VHU9~_S&eBUEOabE=LBlD(Ky|-ho*7{SN)qTK-A*f)T}2p&CQYiP|#F0NzKhSL_ZqX=rvQduN6rZk##p6j@jE;Ehnau`PQMs8nxaxgt{B60Y>huhKeasmMNbeMMBMZTUEz?k7;!--ttiakP#9aUbr?l*rD|uH1Mca-|PFJxt5XuLwTZA@8vjkstj);EU?nR^a#kn_H2!@*{b5C;7_b4!1_*=os=&~j}Zv0zxC6h%B9+E<Ug1glj$Ja=-UTJ5H#~cd*&iXF*O$QMiOv=c(ApyhTXfp6o}%+w{<XLP9rcK$a9BWJaO~S`+w+ngo#i0IfpmvH;56o4JJh)*=<*cF(pxl`i;h-!L<>QRI@lR=S@#Y-yrg#kEIzu)At(jOtSCT)Hhe}vgT=hK^Y*s?IJ*2c~$Kk#=|nLkd2UzzjBr~;^<q{Y|}s?-So~Tb=jGYz9zv>32#&td;t<p-O#>!o)0*ZYQVYh54+T+bCBe19>h(z_`+08u%1lNn#I>SL6KmgRBxH?%}>Qe)WRNo@>pBkvGC}w)o%tA-!TXHjLQ)*saI`bLb~cCS&tgZ9PfmI*LjtQGQt0w`5_tz!R}>=PqlQv?xv2WIV0YFK2Q6Sg_*6zf3q{*ygPaok%j_1E0p;&AGZ35rxg3TBOo2Frf$xwS)OuO`J7}tym9oJvLX|uMJ8usUt{bZKuy5T*(A<Fv5BTtHLNK<g#oo!;<QV7J_bO1@B<65#VMHOn-}P9FxLihUr~`alf6h#5KZIvRtR*Jw_UB@d^*<=OYJ5g8Q$6VwU7?9MY<p4;WPMdUw{f!kI0>DwRHt9;E$6V5V_s9)0k<7qx(LoSc#7i#XRVID4xZcB#$*qDM8UFEoYKEBMu^wip$r@MFZauTpIJLjnv&!K03f!HR4zhkd~pC;59uW1IZ->vF6ZJD-SC%fJd9VDlA3D;G`0C9`H?j6Mi@_o#yr!-k-Ul^Y@N_#-#8sav)d}%N?D{TsqBil(gk7r+WU!f|tKCoL4W#t*nWZl?)caWUdXV$KoUTtUf*}mplpf&@>bJcQ5<X&;R^aKl;vxzxu|f|NJek`NO~Y<sbj$@BaNd{2zXyyZhx|`t*x`@acDc^~0}z`@?ts=F@k6Sr@MX0L|keUD3dH<VmFl+1|Aw9cQo=(Vi;fxS~@~4?D?IGQaBpV0h<<?DQX=Wvx!cg!9v1>4zVD`_p&-!{4^Za5#Vzf)CTo#u}6yO(w90e$4QO#E&LEBhs*g0mZ#J!lBdjU5BE}u(?ZBFQKxbs>|wl)1Q7F|L=arIjjNV=U_H_v_j9BS!cS+xuEBAuV;&0NvYxDa#?l)s>sSY<iv)=tIZb_bg92;|EQF2H><4=h$LhxA!ECP+&f3vi!X`o9Z}Ly1)5$ni}$|6M`fgrj$+N!#>vmgSc5=%I=}K+t;5btpaxJDRxK}EbNZ!>00b2)U1oGVQmWs|+r~Q}%01#4G;3V)d%gmI$UABWBe01EDk!0?!-r9$;MbI9mmEd9&FC=&hDI4f8E=|FPhEHi@eviur;v1p%hfk(1FFQ7A|R-wu_-F&bTs40k98}Id6?H>JRthLKXd%BGEk2sr0Zrs(F2J%PClv2HlGqekDpW}HS24k9}HR8nH}b`VlSU-iwK=mNQV?{{3@2d*H!mey-d4QG(JmOZFCQ;f8?MTL1sgN`ddruehF@pi0lbAFmVBSRAJJvHK_F-@-Qz*sXhfd%RO<Byi*xrRaDEHLg2SFdlyiG?5)}L=2bR9Z!OJzStmTR07D1dqGo=rq&g7u7ZHQMz|20A+WgRv3I4qu8~P@zyN#M_IB;9aWesRoWN;$H)0@=CodhCKBSzemHQGS3MJgcZR?L=#vW8_{l6l1ajtru9rcMi1D67;r$#XHOi~WJTayR_MQN*ERKm{&M>&?Svu3VKP!ZDfJA&M5(Lg&RY*3@QetDgGc?eL<GUYTPEu}WvG-7yTdUK+_Bv7qcci~8E^TTc&=X+&qccSsQcL?Pd$p;iCDXPfz3_z`H=7Mj;suIzI??j1Fg0WMsdTK-s&@qB(`Qv-pLZZj{S5%8ojBZoGaue+e>D~$@}5ikntr$?>7Pgm@$o*DqrPc_oq8}qGeNBK>s6WDg*P<6ZPP<5D)*Rf;=r8P9W-uUb1E{>dx4iC9)t~!v}F;)JC)wr(~rnaYgg;k!@+-oMXK(szJ;uWm*9an_y^U)y}huX1$o3oJydT54Bzc(;)7rCf2wCKS%P_J4Y5uF^M7q$)g1-XB9Q8Vyk=e_&VlP%_PBNZ0hz^Gwp!7)7|VLl~^!PQ}`QDF$3FnOCYBrMs}T2px^W7uj)f9<Bz5Ed)|dv8ax&6>5h-Nf#ylwLFi(B`Wrt5y@C1|VqLQJ)GZdv#af;B_rBiXOhuE2$Mvd*gdQVI{W82JQ5%DRFPoNa!9|O{g%0VO9dy4enhH`^Ivw(X@c@P8(6;9!z=h5}#~%6%RyN53Awb5Y`>VqVO|Kog>c95$RI{bmrM&BlewaP`dk_(QbN(MXy;kCOg?DeN!b9aD~XT*RSZ+Cr}KEj_(-|KVc<K0%hQgD5u-P6T+Z)wgWZz0u$8;=mr8`sB~p#a#;`6IV0-~8`|1>YZX0(BSTph*B}3BD3t8Q^mJ7R%=R8Y52Te(^nSfL3N#Nd?uG7sV=YjE=Ff}HL4betjomjayNgvP6JDt;x#YZJx^<mm{K+dpOh{_AQ}xuIVnvRWaL#O;s0?_pnWa0VUY#B!^Q;$YyJ$#Nv*!?i4NmRp5xA~w4er>;9rUW1&Y+Vus2-aYaf0|YLq=t8s~zeGm%R7D|2?F(he9MB6xPJHHPWJ5KTGFoGM8#SKcoluOUTTwrxuN$v=TqP4E)t!{_=|-A_hNx{W~B2$Ry$K|KQ`l{DwW<Cybs^SURP++B<-PaB@1LB*UDnbGMqW`1OS`DmtI@(_h0^fBs)S{@!1F{I`Gb@z;L)<9C0gpS}b@0|R8dKOexk;Koi;A$pF;Lx29HCkqAEY;CJrf^3aYJ{$K|x~&@;D0q!8%zQuB>OzlUAUEO&DyF)h{+hr1;g2Lxf8mcm{q~=I_09io*PMf%dj<9aP&ydJmwx=yAAR+&zWDH+Kl<wXe`2@#qu>1aJAa~A`K~X%{_(&5YrglxH-GcPFa6qkB96YuZ9HZQxs2U)^6kx-<kRm30lJT`ABR+^R|oz(AoQ9eQ=J?F!ULeoAOcyX+Bs_o0KEcgOh_E`A~&zn(CZ3ocppl-(9<68$XFvzd+rf>&F`#PEwz<It}i{G%IbPP;VM<POoWLIWN9Q7%$sU)*LR{8U`!*~b0PFZnKuyIHHZ#zAfvNo6be*lf!W)cO0pZ8eC^WX7l7v)40tDtl7PSf!yvq@KfXPfO9rc99_+hx;9^fO$vJr521+mhDp~NtsVJ}dZ2g*9O|x*(i&m)~?ck~V!c>6vrre~J7U_$<Q8wC3aRGb0+&lztgW#I=s;Vr{iq!1?-@8u$ef+&&`1rm5^5NINh2gOPSQ^p`!06e;fhhu<0cfvzMYYF`BOH>!Yrrz8y89>yNJV#Y6*`_{y{b$|UYvk$J@t3mwCFg|a(dQL%61%~rVUBz;1w)e%u=AA^n8}6Wz@)vDaz4jxOw()@2fzt7drRQT*V_K8`J3pCmsg!)So)dHc28#n5*qy?t5vXMiBRy8l9MlrkaIg0jX}qKYJ+98s3e32)*U@dXJKm$GcJPe!uzT88q@Z+g8o%^AiCQfUa6ADiWb(MV!%bUlWzAQv$|aXw|lGW1+9=<~xOf!tYB<3W>dEZ=96${X668P}_DYitCB3L3wN5V>Ln`2ZbrYMgoyg3V??gfBU?vum1RNKK%Z#u<0Lv_gkNS{&(NM8q}^U4}@5m>RrDFQFJ0eZB-qhe8~($)qu!`CG)kOuO!dhIu)$;i?Io|FzLxts4{i9{j)nx<7&WUpC`5d_qBchi?4p|Prv+cU;py2zWWsI1Eofu9X&1sWHKP}dJ@+d>_*m5#d)=6mQtM!&~V$N0t+T_p1cN#-dw8AIIX_1e+ScLO(Q)+NW<6uU@zXdx@vE{(6!Q7r01A$hdMo<v0ufSf4rpQgh>bd&<O7-J4dCAqDK^**OVlAy`8<{9$Gb(+5&P?B9*<BezX=23guiu2SL+cSEro=uW3|pZ#zGvCru1JPr)?}ZkS|1CuW;ljr^=#*Bb1VCN_$!ifIi5JlBZ-)eKHjS>&JpZ$s4B>i'

def clear_old_bank():
    clear_neighbour()
    scene=bpy.context.scene
    old=bpy.data.objects.get(OLD_NAME)
    if old is None:
        if scene.get('bank_9366204d_cleared'):
            print('BANK_CLEAR_SKIPPED',BANK_ID,flush=True)
            return
        raise ValueError('Expected a bank hull or the cleared-scene provenance marker')
    if old.get('overture_id')!=BANK_ID:raise ValueError('Mismatched original Overture identity')
    count = remove_batch_faces(FACE_INVENTORY, (278, 350, 663, 729))
    source={k:old[k] for k in ('overture_id','source','height_source','sampled_height_m','pixel_count','height_method','height_confidence')}
    source['旧建筑基准标高_m']=round(min(v.co.z for v in old.data.vertices),3)
    source['旧建筑檐顶标高_m']=round(max(v.co.z for v in old.data.vertices),3)
    source['georeferenced_footprint_xz']=[[283.7513,-669.1758],[286.6938,-698.9884],[317.59,-724.8911],[344.0725,-722.4475],[342.6012,-704.8532],[317.0996,-706.8081],[316.1187,-696.5448],[305.82,-697.5222],[303.3679,-667.7096]]
    scene['bank_9366204d_original_geo']=json.dumps(source,ensure_ascii=False)
    bpy.data.objects.remove(old,do_unlink=True)
    scene['bank_9366204d_cleared']=True
    scene['bank_9366204d_removed_batch_faces']=count
    print('BANK_CLEAR_OK',scene['bank_9366204d_removed_batch_faces'],flush=True)

FACE_INVENTORY = 'c-ozv>GF2lRn>2W%4e!vedC4r#qz^yZ^E()L}`Q~Ldql%gC$}EA|`@@iI6I<CGR=sy$gS1u0L8r$}-8x>7Mg6d#^Rum}AUt|HH3+@n3%Q)j#|Gr|<lyum1c$|J?ul^Pl_bN5A#O@BC-I`mewB>HEL_#UK6ipZhyM_vstI_35Af8vpwFyTAXnzx(&U=GrWoKkK+D_&L7z^IvmoY+rBhA;o*My>zehZse8cxuHg0^3I>(`sl0maH`i!(XW(SDQn(ZuRiFzkNM`Art2k-%S$1g7Dt~Ucjs%gm&)+#)D&mE=gw^}ZRbY1VT{@5Uc3}T-G>jZx@YqJ+Dlwt<?BzrGbDQ{=CrDFv##J;)OW=c&RxmXm{%_$+e;_y=~G`mw%&_g%KPd%%Dg+cV!wF9%I(fPX4s|ahSHAbxanpoJ%z0A$}CnbGpE|>DAnnu-D3#1yLnDbMHf+AT`Wzzt&e&`(@Uf7oMtVp_1&^owVZKI2%Z1H@20~`HE1umaDQBgOYf@1oi@&hW47J8zN>cEP8uP(zD|kSjylUNe1Gq;Pq+21<_Ei)d#GWr>~)VV_;b$)bJWmyvtG)xwR;m^?sn|Dh_+bI>ATB~6==H0?n7HKwd}%n-s|goa#tU9ZS+&knELi3xUu&NXXl`m=+}+oOP<k%;-+qBG~d|xa>rdW9DQ)?Q)6olV~IUp-O!AY>qw5J#}NInm#!Z%__{LoV=FOJO|9%*&RkfFwsz)KSaR(2?oyY%R9d~P)n>)`CEd`h=eCWR*UXL9q?e{ItDJJ(Dv@jDrPbN1RZ=f)IcLVS2Da>rV?}n3X3;yGUhf_`_siS0ggbNAT950-Fm}^-?K0S9&I7k!xBcR2oD>ey*(c1C^{zALNTbHeudTWC(#=g~!L6Qia@0lKRz`NEd+#UztY5sNr|QRAG4zt6zW$!(IFB4!mLy{n|KR8U|8V2;xBv8u-}}WczW47x{l+&xf8)Cb9hnog`whjnShu#;^}5_mEPJo1x~i9EWRp^H+DX6agAR{nHH-#B?E0Xuob~2P^5uF?l0ioctS2ZFQysQmeuX_(^xR*pw`sS7i~P47TLEZd(mn?6?#47y<B+><$DO^7j{Q#e^nPUI9Qy`Z<;r>NGwP+}a^7pq>ignPnMnc_#vXO<3;Gq=YN|V>HJiIW40rU47+&-1X5Vta4t4cu3>RA(g;k!z$yRe3ch=y0PQLLidTF^jgDfnTdqTIDMm(wQRYU2c>AUh_VZyz;h84TrcD^IUU1J1Px4YQ@X4K<1{{@>m(LiBxCVKUlZW<g&y~O3Y4wP5Gehpn0rqnje>BEc_Jl9J=PdsCQCwDJ9e4O=hJ?E<PZP}Kv@p+7Go-(?hs~adRht<to7uP%Wi@ls(cjscms>fick91Z9F>@K^Btw9J)rXR9oEVUuT8v&EC1XzsI9&G94w>7*npnae3@7doHtlmkIlISkbK+8Sug=e7@0y{^ot#g3m+}tZ#H_G6e?jkY-*M0G^i%8(*b)0+Z}+$aSh4@}*ayd&ea$i(ClW9>oEX3q7OU&X)jqgZT?3>FoRHDBK?lEF!tvK%?nu7~R_6|6cFZ$zAOs32T_EUe7cOhAmDu>UbXN%>c&(;D!A;B|C7=nwaI!*NG{<H3z%7Ja9!`vcMZ3ICW*_Wbb@0U(P{#O^?GRQ8HpjE@!!ccZ34jH_D;wncHdlT(3%Hi&pkhuOcc4QE@f$x7Xgo&o)t~&;r$6`=;Npwl{pROi_}%xf!V13&7U-L2)7=cg4h<k17ki28&&lk<-G2PQTMSM^&9+N^2PnbFKH$^!!Ns}2=teFFcrSKSXQc(Qa+hFwpa1V``}6OA^=tp-%m4W6U;dBpe*Tr;`t<$ZGc@D(Fj?I20I2RVBD6RV_za-7bn{(41G4*02lRsrLfPnty_mp<lt(aj5#8aShYK~>_ZqffW`|Q;K;CSmDzPY?FP^da)3!D`x8d6ar7(xHyKb$t$+?L8#4N&ON3qWo0w6bc2y^MW8dl8auZhLY;dNcTLS!!2c{c>8=_Q;9#u#qEs&Rihuow@gznr)>N4=VB<d--XJMYYHFFP2!`|KR}>W5of2X?~<8o1Fi9FDy(J1P~9S6G@J-OSpBPrvc4FaG4e{-0g=^qoKZ^v{3w$A9sgpT76?AOGbyKL5(s*^#$Ze=q87U;e8fefevD_~kEt@5|r$%g_Jzdml74=FYMm{I&OB`-k()W5p~sRf5q$Y}|9=06YB2y0(0mbA;1t7h2J`Q4+{*tFv(&jRBZR4Zr<`XF&h3c{}*9EVvST<|`CUn;$m(3wXk7xrh87Zn{?*9Kw}{IlS!#Sm^KW0SE}kPI(XBr{$q=6HckMx?&9gUOAUrG8R0?1WDsgvDRUL)Sww7;72gFJ)I83?z$Q8FoK=Doe>Vi3Bpp24u+y%Oo=lE4<9S9=8k!h+&7LA)5&7{#>DW}q4o&xIf5#!myav85Fssit*r0z{7mYT)4}4L)QzT=$i8znZowPt>QBhcMOf8vg#+}?Pv5CRxHzkh^_2UmTzSNta0P{RvU}tmVe&^vAHHS+@q9-f`dMdez-@C;BDu@MnY3Q32kd&59boXbsvG7D5AbWlNvhq@Oa+bzk@IV;+RRSjLNHW-eQ~7BngM))>4=cDag3$F7AIfS2Y%RtM~1`Gd3fw8kcehr<d#PfT%b9F_m2*4A6*lMwbCC825jqOU2dK8#${~NVM<5{2m^d)-iL^dl?%`~K5K5V9au}kL^$sJUu(~C9Tgk!kc8RH{XnH^2o6`~4-V6)(m|88fog%(hVAWmI&7l3FjE${u&WOakK09r^jBM)VmNhJN$}MeHCM45c$4@ahskI?YcbBujg`lx%D$?@>M+DB_fj5Oa#|pHSSl{h97|=3U|Udh4km^xV@gr`aZWGz<maSZb1(^%!oKh-JKG1bgLZ^%a?Xq@d9+UzCBW9fooq0BI>P7zqiZ|6dTf0A4pyLZ*y8?FDd!Uo4E=zk>4V3Ey%+|NAO$;qChYp^8{Y-EKK=F|fAv@YosWF^oo@=e;0YN-V6E{7cNvl(h`CT)ZU!sO3FH1p%U$>!FE(Mi;?%|Q<jwGWXywmxO?W%53Chmf@OHYO&HAAqW8{R_VsdDlDE$KEPSUG(aNLBLvU#i(z-y#7I@m0p45Z4zjy-Y$;pG8+xK+#Mo&rp7R*nc9KN@dCw}&H{j#Ej;Xf)JURIZ+IIqas~pipq{>kb0Zmu6?Y`jEs$t_&gvL(W_?JOp#;^C>qZEUF-`o}qogx1Y`N{NWG2`ra@7_%D9=#lQT)=imM}A8Q2@#<E5P#Jnq}w4jnGD^?<NNyV4~ixLpcv7mOrf&IiiJQ<4$XiT)6X}bph#LHwzzdJ9&u*wE^CQQc1J%6Sve<bG9Z~i)Fr)y5QcG&T*xN5ka#R3pXE(bsHX~-6nHWlfQe`BA{I2P}KWcwMRI$TglwoS246l`HTrOUE2>Iv4ACPo<=Qs}8^;2^FAo*~GF35^aBj@)N2+1X169V*-^_@tDk5eqOAj&xu$zD#4>{M#x}q$*J#jM;X$Dv}=`eb7SY&4L48aUxtYe;ek+$5i~mXNW4CK;L!t>=~esIP9EEdw4`r2R3o<NM|!^T=8i=&vPbfG`$bv5K~87WEQNL<8AWuaB^Q3{6ROwwPT)~6F>Q(VWxO-1a8-X*8!Z09d<6FqPWCCoJkvnFd!T-DPVLx5?(i)pJNDhg2p`M)Y&d>_*@QNFwV%iV{bupBzCZ^MM`YAU&BN8xtzu3K++mLM-cCEkACr>tXa9-5ibEq(bmpdxLv8dzI^%{w)f>9ee2U7eDjOn`zJsC;eV6ueg7YS{??y;{`Q}J`pfVCe=#;(Utf6W4p?wbwKmX8#1D{$tD5te*kQL7L*lkq+(RY-xpgBc95}{W&fAq@Mlo`_ff%T+ju%=8Bk^n!hS=gW!hwHA46W?XG?f%DvaA*fs_u<8;^=1Iu49()6>k_8(2XPDYEV;<5OYAKv+l^1g(7hepyAs7LiIw!=w2WLe|HZUQPFO8#s|*r<Omj`8ivKrkmm~-hy&jZ4QAd3mH~5)0bD_y+2I)YyopY0klJDt0p5uK$40Kq-yC*B_kez|AV}{h*Q9N)SDJ|*PVvR`(37>+0F`CGEf|<5L>WQ@pF#{8YZy?aI~tlRLcX3W#yo4oD4l4?(_|J>O2sFLv^V{cxR!j3%sNh=p}B`6B%SRFMO({AZ$ssK2b+bc*wF^*eP>S~x%^|%ZgVW-K@tT;3`=gNQW}RHVv0;*pNy3XUl8QHxBF#UCdSyx&O?e#Q7&VDZE^Xm73SjYym-ZTk^W~vg-Y`V%%I)VKsu*p6SH+r%K(((dPFsW%Lno`P~CTrW(F`ugT+h)fEy2AU^<P>#*s<q8BA2xc!xcAWX+A&LEgs60~T3PQMQD$<%xOM>=m1~*csrs*GWks)|0Ba6{z1rP$hU2w%zQypoSH_&OhKm?S|H1LDBNCOb3E%?O9&rqcA(%WZ_x_UkT&(-9Wh8bg4A~<B8pXN1b<I0vlC0elYn3do>n<>vJN77!XWXw++!O$nn~}>oq?-#=)Z^IFn`iVG3&ZjcD7c$DV46hC&OviLyQD)Z4pZ73X<#$To)yzG&~dW#GB;Xz=c8La0W!;3b7GpS7A(fUA34ajIAf8t}yr40EcOz#NtiaPh<rqhp7;&}fkv7Z&^1`Tlj!HUvOcMi&2AaL<lt9FyPi4Z?FdSjLtUPGiK$nSm%;OmA?q-ME}mX%&mjatPtP{BDU0Q#SpV9GVRh<xfc;GA@cnIo^tu>}L}r0)mpbs5E?%`H94xZ&XuBBbc8+@1NjD^c|frY=`)k!Qv^7si^Zc4Z_LCqHe)q&J*kmp;W*JmL{y*4QfHbu<>T|R;Z?4N=2ddn^S0`_!T}pc~P_r64#GqXBOKUlaD@o?%udQG85&Bl{j<&$4S2kYm97V6;Hc%sR~n6XcG*I+cdB`?Qo78dy8vx7E(bG^ZTqq>k$`hSr9G<;sL`O2##ka4t1yyO@}-slQ@};0Jn#DA*-a91`ZHGH5cL}`nR>fTt$QeCJm8bwwk5K5q^N^igpxOx&hNefdjb7sArGf;tBj%hsJ85O9c!RZsWh<!7cWmxaG;U<K^o%*k&<nRptU#B^qN2Do*d%$cY=C<~tDD1M?fmud=rp`GE&>1^L3=O0g(4HY-}gVaJ+ST}wA@d|~kW7TCM(Hl#=~vIG^_t(w0VI}Qtr24q^WP!BRPNYhCRLr$Jy0^b7?B}Q9(HRwQ#vFIBu0KC~riy_~daNZY#G;m)tA}0W<${sZHwH4>Q0Y}&;jMTCqP%#;)9|}jtk5G9KZ^Wsjb?=MkEvO_erm`y;vogOe$C~d3W{@wsdLRxN1CT%}5mt8fgVSFRUku0F#<gm0NEl=aG8*q{(UA$h)DFXS9*S;EVWxgT12<4#*P=;KhvQkQi%dkfybreKTn3X^@?b%ZuEk1WBrZ-Y)@XF-uztq@@?{Ux@xXpb4c~y@>J}vABVmHN3v|LszfJRgwz&~8DDQ4Iq5NkItmN*Mz0qxB^bImp)|${F+aaZ5nu2d$$D}`*)cnafqtjD1dN0Arxob-l%R94Z=u{6wfsO>{KOf?_#t505uxX1ya*Jr}A?MP3E+!}ro~2H7m{gDDBszczgq6DXZWyS=MnwT~0ySz6c4}u0i1k)DjRj?AWQz|(=@3x0ZPR^G0U%s4xYL1YbJA^sHcB0Bk+WtFU-3xT6{;G?ZD<0MV0&Q&T+6ofi32AR&OBHev}<vW!XV4<1?R>(EWV&@&1NUTKVgw}JK*5b+7sUZZrMtNjmLlpY{e|hqT9aB%O`B;Lba%VseFOw_i*tbg~hRv39z#?5PJZs!6TZUlYgR;6U9IjUc42rX$23HgAv^kqHn`3&+0DYCh&Mf8K@5k<?{Bi&X~^_fDBT^E|nGJN3lW(1Ioi}0$nbZvAJ}&EC-FZacBd%9f*@LKI~snkb$B@AK4i~GL;OQ@FzHFH)B?iUPV;q5rMQL>L8M6mj-A8c;0kW3;|k)e(5+=a};c!S016ER+=#dC~X)hrihQrH|iz4UL5k6&MQ7<9Dtu;x5}_M^nCJx@3@?d1-q$cO!A9Bpu+avy&R!Kh$9Qig3zyM@zGr{UI!oViqu)M%yErq!UcFi@GLFuqY$n^RD$x$W)sNA1636RkA3HtE5RAmz5#a>ez((6PDC)kv=EOL)2tDO5HMhncf1^Qzqq*JfCx72n2`1nfW<x(+b)l}d*l#!aF&ioHqHb<D3Abn`?jkk-tb!7_X=nXFX%U_=o{7xzwin{Yy)ImhZj=kk{%P)y+j~Y=F3^Kf`(Hd_V{>wKD%vJ*jPG$j{e4N<d?p1SkHk_wAL)$<nj9uN2n77CYc`QJBMQGI%#Mhy9f^Ok?Vsf;bP2zVP9umY@~V^k;w=2BSIrxFQ|G{aqy)$6u25*%UmYL!VQW|lntTmFBr-qz{YX4`@IWdd0<Zk<=JqpPh>!Pl_#ID4>XWo%IHlFYzB+AGxNnJ@lq%te!}<oGQy{-paTDh)Emza9n>f^Bzpm{dqHid1CughJ{q`l%4RD1OWFk=WziqrwAoa49PYfItp<tJD)zoj8BR1jmj<Il{8u}*w<%jb<WX>8MtxG{_7Fc)^n2S4A$x-o^Y{+Dl@UsX%s9W?GkU5=3$DN~6jQ(r;T?UjJPOzz#rGy$=7}<l3B1C_n?lMKGt3-#XgjoEw|7H$iOb#(ydj?37$2VxTmV~8Zg$4M6d`Gxg<3d&#fpOB#@xycp;gqlQ4I9B#mkjL>E5s~Hq{d;hz;AU7Pk$s&6O@FFnmJdKLdaYLo<*EO3T|tKoHx2{4N-uD;6_k+mKCdLknL{rVKlt5C<rUpHI6_WuqnM@JIFKdXd}Jv940r<s&_YeC5mlF}MQD+#mp!qMntNtM)FqEPsHtQ>@6yygW3UggfFCcMGF~NOvgWo{m!n?;}WpKWnaURGG!iw#rbrs|=A%-HsJo42!}IDNk06@wEgzAlecN?mo(orWu$Z)(_+6){Pb%<#XF$WszR5Myo3H6d~aNtHC3bte???f^+G?wvvtAUlagrAzI`KAC3OU85M}!vN%ALI#Yx!O-VIlwV9n6aP*G2ns!3~6G)_bE129i%&7y?Fyr7I4l-z`BgTc!jbqJ$KQ}@dRGt+Fzk(<=sf&M@xi3HmB|D6`HF;*IU<-i0P5r`2Vge=<!x)dR@}>z>yXc+{)yxLSp)1b}I5l*h!8U9?Cm?0lz!|aNP0L_kM5c#~f-+W%XuGUDoXn+UONe0gZhCMnI2P8nLs{Dq5tJ*o=SA7=aQO-LdWuF`C?(>O(1Im9{989t1DQK2csK(-Y;qoh0S&a%ELgCRSVts`QgEg?k6}eF0#tvoUa3>dC<${;!J>xi?j0D^2^a&UPRRLj<)ik(<D7zkc3Pxg6=@0P#rET!%y-D12kec%0M!;PKt8iW{c_*9{_?6lBC<eVgGWr|rP~~L=vK}5AR}HxWJpT)#9MTBZJ`lS@H@VdB{R$^4%z~NDOl^8h5!*cb56hGa!1SP9qh1Ikk?ljKr$zdPfUyTLjMA{$D#!dvvD)9X<g|?<Eu^q1e3Y`Nw=Z`A=C)oN}|zRQ$b_Fqq)!`WoF?uXrxMSK#DNTH6<W3dr;HYHiI!_E)bp$=<FeRV!8ap5n_Q+S_loJ7_z|zK;o-cu2$t_8O=U{8$a?B219ZpCZR`0O6l-H^q^#b4X3x|^^vP68C{CI$HCjxFXvSKI3+`3GGz$wW>*yzsI6=ZDxIpJ`&bC`=I<+D!`Pv)___s~HH!`##mQB%cif11Q8}v1Z!LCOe&2u(&&tmhA3CdInR>uM`NXI~q=yp&AHvRHh}{3M<h_VbR|<&#v&Tksp%WRm7TCs+p9@gx0Y{EmsA|Q+A2})*CATj}W9+fO_X}$UtHK|dI$>K}RXlj(Z|%FdK%{R!Co1-EUTg>&q2xzj3m4d5Rah5<4V8E%+sBUY1*sNrf_ygBgp%e2qoh36?q6+URKN@m2Z`LxZYblVRss!NQt_O{>QM@jn+7SsC%Xu~6^?s*2CDFowvQ@<2|)H{{f>RT(r(>pzj0#2n1Z`0IzS&@ito6uE|ld&8Z6#-A5B*(2<M*;l$0MbIgc+vSG(n=!)Ls@J$w!l6Klj(8$*UZ2TqC#ibT}HyX~s7F33=v^`*xq#0nHxRT4Rv0c<WExqQo<Cz%%IXP}}1MhgVLV10@h5?iA%B^PW8ADmR648t3Mq1Dm4(z;@-2>%w0T3?iuqSY6MQRbrsxS%$xkN7@hrDd_*b+d>g!9BYrYxj&Q!1GZmIKL2&;bd3f5-nw!dKYdkC>5MSEWy$PfL97WW_|`+?=Q{F6+s^P4|pQm$0~-lyEJmfOe}s6I_|m=f)}WGb+l|P4u;JL2!G2y4c2eZ&Kp)rugKU+w>|8H&*P+xS>f-tk|c8#<=5@&xpdXdOz<zymvlpN0?{)aMBjcI=0K!ah`Vw5&%RW{sv4~oi+{N@z%wc-Run1=(=_r)79->QS4GfG>Q-n%kN09c$5<@@pe&+JHg;ZLbfwJ3Hsg8Qd{@6X1gJvJ!ct+vtFJ-KMri|1X}4;Gg;IjVJN6NO<gBo+!xdPB&92L(ztCo?pk`E^Z*7m~z_t$ur~nkzPDjBhI;i43%BfZ3zR_xquB%xg7_0c?_>_+7Q9$fkS)f$s5tCPb^IB*icgwkY915qyNFd4&X?yVlq4aBUfYC;}Rn=#;*XJnm@%p+7*u%OlvW3fle|m`NfNj`qXJtcmhnORb$I6FM4h@rUIBrDytCPwXP}**D$ny(Xbcf+UjsP~`{UPSw6$Z#rQ#8e{9^oF>J}S2f$M^({?68~x>8B!0JA9ldSnWVe&*d#7HbnPeRX91Yz&HSo5yE$c#;pyj((K-i$#sQ+ON{Th<3zZf2?d80+e$R$d#8uNoC%e&cWvx1a^w-fI1fw2p&nNnI8|sFsIL!#FsNEZ&qMB3g@BPHRN6*FI3;W?T9AQ_-f=rcbz^p^32D)kqV$|9^R>JUvBQdmrV3sID_5>Rtt{yDlQoczi00D@c|X_7x?U9!gf9BBEm5NEM8y-r%_m;c%K4AV>r!Q@3JYoXh_c4{V?Oh81S|p$^>W;~6X%TPYsV;J$7&SNh8u&ylT62j;avjK-{clN0)bQmc9u;A3=~V?(u%Tt@kMG<r~^y7>o!E0#YDw6584o_R$uarRah1Z;$`T+f2luiCUdr+L-+>^-Yl3r>QQ;VW`S&Eb!ZoljOgF%nMp!fUrag|1$w8cIdql}qRBUwYWT&O?iZKHVMd(TJ%)*;f;rO6-I!=*x$=tw@YlC#_%XPyLmo9nd7hJ2p;<yers>V$pD-NWZy~jWh?cL%8}x=(Se&+LY#U)Dq*uI>g|NcO#I-=t5<~>yW%zYiQqODZ4uLzHV?|~y#Yg}?|B-(TDq_aZfp#d}SA+?U_&t<XLT*`Ina3(Kj$mTZ%j)p>slgEd{F|=%1^!_Y1qsYQ-1~HgPE}Ij9iWmeZ2>UegKt`3R?QX?(<YA{qGI~U0HYY#Lt|ZFtxyL`^EB&mxo`?#V%QF0l2I}Ctb=g92?HQj;gNYun9=fSTU{klO+ZNC+Fsq_l=4=CPv!1SWN^~5$8Rpxd0EuQ1$=Zu_}~)$x&+8Wh7@%;wTF5wY0PTEc;-E8jB8kUnwy*`{#qc#=QZ>I(n}?RYb*X>r&iU8Ct^0d%Wk{33B|$x)!2Y$V|=KiiH2%uUe$kmMDH*o{3pM>Ej_>y#Zz$Y=|tXZdC`s#!u@i}5DoDq2;sEQ0Zt`e#@<zGj|r2+w<1qt{3w~4tQT06%S#6jr4Lm&0{8(ZcJ*1zx8d3l#??+5a>`dFfZ@{TMTe8}Y3`)MF93KZPoWhKH!-=z6Rp4jGvg#U-1!*&RmLQR%#UB=46wi`zgHbe;;@I<INYYKLh?7%z)6dsw|NC@0z*Ns1XX<$lUoCJ&ebVze=SPJvfrb3p2k_W1_A^kw0$La@eZ#U0gr^VmQus$t|j6iAZMqD?Lv^d#fG*IQR})2d%i3Mg2KUb%odb5$(D5S0iOns%|~_N#`r4B8;3$&9=Gx`We19lI)Tu8_<$X&oU7tT3T(i#!-HB_L{JJ?j5xeZ8SEUwmE<2@bOja4)rXK2`m^IM=g5UP7DGwEmu&QEn}L+cQ=9P2K>BT5@98ZzTWG~#(5v2Iym(&=)d3u;aN!2FlAor);GuX;Bv%ZtdUmia3S8n`*di;S!Pxg5m96W7NdGEHtU{w598EK^h!`xe9_QAa=ugY(oFQJflEUf_hM=krbI1}a=T)(xBaWSh5cm}flPXXgE6cMsW@3>CSej~FA})$sG?lp#$7va8;vHX1L8hQ!eTS|WOR_Ju(af%>V*5x2ITbPW9ak<}W@REaf#OM+m6u;HlY!ksc9mh1GqW&*S{gY#P>6c0o=^GW3y%xvu-5F<LX>WVU3sWr@%L>Smaupc$D@$F6&%$ZF~yk>g!#PF0o#VHT-8+X_=G2XJE+>3Z|#PKu!x`vAQmF20L!{72Fp76EllAR9EGfohN~8p4dfdFq;OSM4i0EbEN!u&Evl45VdYnpko-LI&n3g$<J*n~FS%WYnmF(2m4BfVDhR|nJle@|PkX9~;I_L>l|$LaL>VYh(>~IhJFyA?d1_u;XSKhp;%iw&kL{UHTT|I?&-WbBA4AL@=Hl3K!dG4vvVdA_<pxyVFkaqD&2)%>RAOPR&#MP7;t#-?8W(N7*jNbWhT`)D#dJr<KA~Pv*j+g|R_q6IO^B7MqG21a3Fl0;^Wjvr)USNHt6>0KDi#EJMK7G!40{FPtGNJ`;D|}EM-3fl9N>7+hGjfpXSHPGy&<c;ZYw#`O|TrD4TNlg?aY_SKzFj#@H)T2u_q~2<TY_kv8yM>(iU4qj)*Bxg7vVB0ix_CUywpvzLmXM4W>$PgQ~wQS}>#wufnq`?RzwRsG%3W=Q5JP2xU4cSysJ_#&uW`KYZpa*dB)MhgE+dH#Ter70{7*kIRA43n$ajuza1h>z<O5`c}Hk{mH=DrMSfIp}YMBKy&TGDHm8>`$#{{!50r#wY(NW<S2DkJ^{(xnaMyn&E(6IB9v&b^9r_A#|+0z7^9_w*<rk#J{%j!XU%###+*hq#;#_RUq#oLn_3vUn%9i`ZXsh*Iaz;kfKgRC2aCmtx@g>lRecgK1Md4JydZUsuRCx+A8aKq0ILP&C@2tCo-rx-ApH)e81Rj*)SW^%a|{=rN4{<jthtSum$}T)Q}1bVE>s~otg@>s%~Lb}1cCjoe&h{PVI@vI<$;ysz#_Eb_2D$rwH+$N*Ww2duFhH`;HV$~ToJiDgMn28N3h4B4iLD&eD2qQ>FNLuaT)qfwne#=3D%`%My~Ehlo3$p+DBr1T_CS7&?2Y-w7)_XSWk@+P6ib;a;o-iZdjGceOWm2aASQm4rypAIkU8dJ~}#r7Y|_Df!15C&8=P!mb}0Irj15Qu+ZFIlhsl0FUJj6p_6Q3tXx&O=#VxLS7VPs-F7QwRsk;f!rhSZp)bQ%_5PYvi|;UI75`2Yr4{mm<OR;#J#4yJ=4YRwiW|tB;{KK>DVD?l)L@3VNJ}H)#qrI^(S=jAY;&tOs#@cE+{s6lvb!LjsaV8%`v`S`&gdK^OwWX;Y9J8iQ^Ae<N-8`~q1=K)Q?a#?Eg4{rX9oGBYpI3<v*gE7pAlCZOm1Cu-sz5@$S>~>rx|Kgg(bnU%vQy-TwAp`98x+j6ztV1n?kczvi!=WI2z6aG$U=Jig1qJRY#K5{^uVSLIWG%ySTjYn8JpHmL#;4>v$QK)D-()OFjGs$X=*2w*XVb*08X+JXEDsX91YEp>I)5N)~pMW~l~;d0=ZC5YA{e!(46yg=?wdJUrN5B92fn+(xd$P6uQU<rYBzHfr}*@2g^u0NYlDtQlr$h?gFY{#e1zkow5Q(Lh-c>n+ZnBO@5O{*;DcA&06W7YfKAp&zXd`QZDYEZ(C@jlqoLDlScZze!5K0C~deRalE4?G`Tti~*#pD7-7q9IIj&>SItM+Pwy0gvpI4Bp?(QW8?vcrY2c<#~tfs@Hq6SQQQk3!<)p{)GH2!NP`|1<0d*gim+!<lVYKBi}A9x2otT7eJ~4@pkS(e+E&CdqS_y2;YgWjmCwbR^&6U&9eOp*^KOlrK#o8oyulEFz==^CG)H=UG}d&bhZVGdHJ{f|tq@8=p+VBJ<yc{1{VFVsUU3h})gZ*5h(b<wI4{w=_Xt5)3TLqzw=i+YID{)o-wovyZGb!|q5|NVV_n%T-Q-;Ouonteb(rU@Bg%%h*BA`g({CNwwd&mKi^lP1H)oI*FuDS;U=;fxGd;Z3N}ReH62-WSCLg@X8~ZAphl#P7uP$wfe{7{wmjbqyM2HbPt&V*w$I6lrxN6(M0oHT8#X5$vMM|J!;X7G31UBOoeb|cw6vwMMRo~rED!UGERI$Ox)rX}Tywa^|Kt;P6dZ7~6GA$U9krOPY$G4&bz4c7MCb~p3&U#NP+vVI(bgYxnqX*2pg8)drQ4>}X(qryko{t5=tX?u(H044J-BgI$Ob&0Y3P&^wj3Qb_{W$Q=sYV)b4KE^+SgKQROKO|5JYNb!^=w_G)#$bPB1kO$0aI0tWHQi!LNzJ40fbcBZKy9K=$LV`#nx8GRo$pj90_k^3XJ12l<<ON`0mXLV^Ks&0X*P7Sy95&92RiN>MUQFl*5OMhL&MJ<(=Av#0pB^FOcw6it{5%HqD?y?QVfamjhY>1Fnr@^#cEjB@FZg4qu$))rofHb5s)y99nGwe#s$?U<w-h@hnI6hX8G6d9(RPYy@V9=#TP_#vT)>w?#A+>WNlfrh<{OS5#-fI@Y;^PmK<B#aBB>tCa}g0+hLdRUm9EddJ>(rJJh~+Qq(0<ziQ(C3<vqnN6s5wW<}n9wosn<ciEW!HEg7<Oa2BFq|xPR7mfY<0;aiB72Z^xZBpx+79y*8tw{!((>$znfDh-=U!O(+#R+woh5nU3*IfOt1oPk#c5ebSrGsrsWxA6)?$^QesY)lB{pWvI2|@dQP=)TGjPHeSB5Bh{nAK~*rQcEf^-%k1Dk?IhA250wqbpjqIE^3%&<3;A+SV{w{m<A=g3+iYC#k5UzK<muWmT1nao3H5ryS-gv!++3lWlhG}?R{SXcwAhlo7n{mGDZBM#xJVk?+VxQZ-#TzMPZlX(QTc@M9~`s87muan2`1dl_C;Bw|Gsl+E?;}eq4ZCPhZ!EbTwP+`i#SX~tU4ZgDjo(tDzumJ}eVwT)fZWh;uYyxj6Ve~c@YqMXniZD4vrd3{!PXixV9sIlZ$3CboGRcjpbx0PtQ6Ak#rA-j1+m6)Ca!2P@>=u`6Bm}+g6@xl;*ZP>yRhc@*gSn(+$-%m<7OXENAU~$MtTMONXseyZN=6i(Q%&uK{{Y&?LZ^ZOFe8n*ct9lr6!aSt;uAlb_*E;rKtL?awKp_oS@EBh3cldFA6T5?^r`?G#<bz_RpD{fokNqX@nvaPfV+^l*sqZ`bQL-R28$TM4cHRmz9F(_zsU>ng)2J3j+<%#k%gVC(g{I?y2nA=2jSA_0)DMSYxjB0J<4A7RUvqIiTS#3#BjZMb=p=%;yrRrOj32a;UzXMT1B<;$Uc=izUmgB!L7^AYCe_G*NTvH$_-p-i#4^W$*$hTTCt!0^@Ia5`*M$75tj#`pyw@WG4yM^l5oUr!X$z+w%#=DQ0bI!7f;UaSq&dzJ*dUjDJ<-)youd_`lpFJLz~%w8Orx?*=nr`uZRFS6CuxCb?^#=J{`(gL<JOO^ez5^53EW$L$%?v#$I54uy*_n4q8=t=Dg~h_yqM~`Uh48|Ar#z92hRe!iPw}sF((~Se4ASa(oPdP2E|uy<Qs%9HOZtiiHUN6<(@{{D^FDthQy-v$Ni)QRR&4Hrb~75F~Wr+^lX+0!(D_Ay!LaU-Nnyt%lTfGgQs;ve+u8EUP250{+DWSqA@scq|xNH7v=yxaJG2_K7Q+hS3QolU2$Z21aGssH*u2SZdN7rD^d5<s{DJJgEG?yzvM?yT*7pcc4S&sUrGv<;i(aA!2_Gg%uMDDhQQ>%CGGZqphIjhUUMvira9;@hGvc(83F1<KEQj?9>Eg`#5FN_*lKgKN5l)8=?4%dB*cbiAAnRPQ!*DS@bAImG8rjZ_NGGA1!r*3^jyYjZHHOrThu&S(UO#HdsSsGTrD$fuXzv=ol#?SFpG+HImJYX>$;fb?6S2N4=6=3)^V?Pkf0+r*u{n(OrJNigOf4j;cyQ-2-FcqiJ^C?bLCV-ZUdHQ0*q1k*mm=Sz!Z&)SFP2%B&4)aUw^3169*I*6US(?ZMIqM7|Fbicynh(7h@mDgBk~;`#vguF6$p=xcogtssSp+^zXBV4$=Nh^h0GO}6!l@UG?*WoT-`v)Gpcs~ds=k&1Ts7T%Cc!vyi}_w{#XHBG5|7>^b9gGV4*t<BY87q<3^GvI{o_zs+@O_C}Qd$!QcSH)pxNV7JufEY~`8BT0PznlhUpru~fRq_c9T>?9FK4M?k13FY)ZD*OohtYz3S4DMri~WWrsq1c7{VDfgD{+k)bHfMn@dCUELi{$g4h9)sMM}?_ls51*u{HDC=>Mw8cU7e96;$Cj5c<l>x4)hkbRBq9<<DC|qZkVfDjHXlVdbwTFqXei_EltJsyF-S+v3P(l``%Zos3Rh=~GoHxcN7jaPLwBN}2<nUUw?4xy{jWUuS<5_5$phBGJ8S)3$}WGrki%%f3`~_8Xr#STBYo?h7gyAZt~{<#5(xTeAwlv9L60WSo}Gn30r6aXJ-}`)=K-HF%9%sH!F#&z+$5F=lm0Zh&?^{Q}4})e=LkyXE*qm(W!hG{5*!mW(hl767o8W3F7esV$tSZN>6{Z>q;kNuHoS14D8Ru9=)8iKsXGMpS7vRx99phq+8ubE=r7t0UGKMx*TzRIDJD&VhepL6E+P305q#3FhW*kC28CaBE@Y*NCQ?pQ`z3ZI_oqobafK`{O!h3D3=GRM}R#spk)Z1XUOcCFPPacvJV7FPd6)szO5pD^p%sK~lHds|HHwT+bI)HIL3$rl$I~0E0?gw1w&1zRHpfP3-!Z94J~GFkeJ5bko2+M^%pikVrS&--|oCta)Tys47Veb3Cp|DN_x1dC{YzIR#4SC?3--=Br{!G|pH-eamms5l$Bu-2<Lk(;8kHzM`2ue2E?3&zL|CIBQaUceT?onxbJSQ8f)0ler+!thiegR5`D)Dqf9eLo6p%^ID=&#q7zcQ8Qv{7GnbPl$;o<%D&xL8mf5V%lOIz`3)b(>Pi!$04Dcj&BDqu54Ag2EtegIUdlQ$Xw~GshWnVZVyY^}kYBV-<0Zrt?CpRmue{0M1tnYR?&{_OU=?Wk2{|~`|8*%bfT;%AtM<?rJ%Y?sr`D$t&#Pt9>?izb>c~|U+L`Dq1$$$qxVmjQcRsSB5+Fw<diSL)CVoeO;nP8o{Z1|9QX>gqCSiO`4s5K+^eV}m<;_ECYL#+QZgR1fB`ekmw{o;*5cAuLw8CpRtMyG_f`|pp2t-~f<zcwGj>fHYcD?muK{KdLm<|?&5AesdLf&e!s270IX}73WP!nB%go2^lw1Px^&?Eu?ZFw7GFws>?JWVC+hq<QA%J(e^-ZZ_!YRO?CY~uASPMmgzqK(>6zf8a_zFN$v@fQi=nZ%?l&avdkC(05hv|s3h+fd>(ss%Q^)Ok}uzCs%4lPBF+c1_k|2OQ$V$ULjHfKaDlt#!VvwdN{9!KEk03u|&axo=Hz9BKAf!v|xBmPhsXsz>!z%dQYL-$3al>%P%Yu6B!BZ2+J3B2k!JQu+18$ys(qiEkhY+)z@~VkWAb)buSV7k;b0Hq8(?IySv2zy5R;$V^3|LFrgthvbNt<xy#iO4?qGsY0&t<iPNF;X}>7P`!C*(EIVm8l|?lk#l9i(bgV=n@R$}3Do#!<rEsf;8b0F#+d%~G(nqJQ@csn({jkgid1&qXu$Ex7Qz)qRL#B`;++OCPVv)%9jOYty{fLDqGQ#yOXwM?SsALZ@Jvl}nBFK?@c3$eqRNmBql;JX0*+4kwU@>!oFAtutm$=MmM+RlO{vGQrEBHoh*fw>QF)`(*3)Unp_euF66bD7IM42=x(F%|LN+AdVc4uxd{>*V&0OkiWKF+>FMcRP7**j|6nrbcV4Y9s5`+LA?Q&;tTG#^HO31MZ0j!rV6k#nF<XEKDUlm*d`Olqegb%@Tl{VUzA@V(1aO!dfUEQ2v9n|qg&*|+~1`yCOmS*t4N&qoI<UL<e^?^DDDXx+Gi;?%+bsDY)r*3a)tQ<H!crzP2HjTng1Z+@Waarm}NsscY1^mcUpJNez$(OB^11CxIq-@OTX<Y!(c-tE?sKO$}=w&{BzKDp<Y>|A|IDi+rRTNxNJ6MuJyl=DxrVs%+9KbbJ+cd<aw^(~pDZ1s-oZvpPR6&`&*PdKBwIw%>uHy4X=9`-Tx@tq#8%Q(2nhk%RN%s8uMEI%B;ql5eUaMtdO;p?jDGZuY(cbJ(E4<<g?s|nwOA&OJF{5$R(qnb7^FXC4K6k=2Z3(Y<BuqN17|s%)Ym1>R$tmBSqbTZUP|)lup=((mgubSef#*jBA4d6s=XUqyF2cz+G#Snl55ObAj|_O}56C!o99O9Owb~SQ&@@e0+C|eiOa;I(U15d#RwCNGD5{`|U8?ob0zv!}hg`LKpif;-umlHG1r%&h7}8YvfV1<HRh>J=kPinchl9+kau5c!8tc2%WaKnT;S~vU(;9QBnAaPxCl|Gmct!IRuPu(o8ILNmid%K23{?t%Hm&gG>1O`utt~!C=HnKlQL>rk$*L|5S@6bY)(b^YTet;z>gxjsb?41DY9gdn7azGnf8_U0vpOHRY*3-~PEP#_ufG$o6<DH%UGRYym3P>sHUP$MPP(c9CL(v6&T4zpXR79lJD09he|<^^cvByQs)k>gN184ryu`Y9ZR3ThaITg{<RLe<!O%R4cP<qxmG(rxW_V66O?}McwQ_M3@Zw0Qa@YJA!ESTT4?aMBVIT9fsskU6W|P8ntdhZV@qS`8`0-^<2mBI-tMj;E{P&G((m{{mB*>KMN3X^~sZg<sWUYdMmD9vc7JrBOvIWp1&d}1Z1FeSzZ;IX$Reu6ISg&(nxu{w%K;*e!rC<TUtTDa&Rj!R4u{cb*!hxHGp1Ry_*LZI{QL}}PTt(9$tfG{fA(J~TK&#t5ie6bwn&#VgO;J@~X2$rD64RuvsfL4L(M}QmwtR#zL(`0tb3PU8z^%HAL;C35Rs)lQ)I~vjlQk826b`P_r)$k)D$P(~3s&9IOSow0hlknWnTiG$y}oA6ryoIc9HT7`>(G;Foe=p=%QNA&TRf_hWCiT%BOVoLtw0K*$x7akZc5Z@j}*j-um7(3&GNu7VGow$1Edm&6@$_)MgsT3?Wm^;W69Ubn=rVj{)Lt`7uuZRQO0%XGq>DYUWX)@={CG7+sG!%fCo%fBPrCIWgnb2=ao%5pxQAqKPqP$XAg)@)yF*Ui)I;sG-9E=T<wM>YHpMUf+ag0T|MsTFNEGwEZO2F@K7~Yh{>$;T7Xc*K|R=B`G4D5Sa6iqmU_<fC3%xqp%)U31v6xF90lhTDqyv{Wgj5q1LCRBE$Yw)bFiHEI=O~;q4!n`0MtgTdw?OT@iks(1G_YPxpRe90+AftF>TcYAqdR#;j@!8A(*w^pd3hAU#S80)2&zEHWd(MXHk}1nhlY$x)SR`MYgW=;!H~;=f&+c{=kY7`5ttJl8t&~gC!9P6jZaS3r@_vUMnu5q4CuM9iM%{meo-XGaW3K(ax1*fNQvbkSXpxXP~*xIk-ad`VbRWsIFI3i-v)i_`wZzbvj3m*_-kSyTQ-*=<ltoz2UhUilo-*rNaL7`gHpg!NL84TW@sX7(3|s4QxWM7WaiIL!Mmbu(bJ7h+a`=4X0?wN~SG}F`@Y4*Nd+=t$<*UoF9z`+wu$s9V%I!<6y&ZPwP&-8UunO&7ART9+`XG*asvB9yaf5nNn%4w;tyE`c4b}SBvPnI<m~CseE1?roL&cv~geQ7EX+kxJ#4A>{7SpsX+-iZm)WM%^_Qxb<5yv9|5$ao|AD$!b;AYVh_R8klLkG>r>@{cbq<!)Jb|AAZt=+!S5^$bA5G+hysn^K*9$L)devxC$56Ezvk+UX`4fc(86eV53A$-nv0=UJDWcxB?(RhC5uBeiUG^l;5lq%-S}LSB55i?pG)PS?gdFY+cunv`V_IV+Ct!}gc8(rRxC7-Ay8T40r6NpzSy=xr(W}0Y)F_z9>7<O2t6KH{WlA|DE{6Rm<QTld^M_zfPVvFpwm{|0D00VY0-(aO`dAtSqcN$qW=H&#v-Yg0rnkLC2SgbtHuYJj+VwL-Zuir3TkCzDZX~w2$m>xCa0?TWafTT9-1BM1$O<hj&(&h<hwbzmWjo@HG<He$sWCQU4u1UomUq7xj8&9n5!t?Ri~ig*HBHyVMB(Rt>!DxRtqYY0;BLR)-k|GDaC{R#@9CwBxpRe=4<q8ypTIpw=`IkG&bAP)L;<A&|@^#r}-vC0~4w<Ln>e66Q~d`kqODyxCmPu2pQzZAx;#>d5VIcY1W6Vv1b;dMun~%^)v@`v5AbLf%fWN(j2;1xWtC3c3EBEQ}MZ%C;{AR-<o+b4Pd$^RkEr3^rd0JZ|)jwm=oH%yp<VKnw(BP9F&|lP`E<*iS|-<cKeU{KuRkn2k4a7sC{9%)uu`uHA=kpQBCCcDvq$;_*XIl;fL9b-p?&>KI70@Ec^{J%*5is7Eq|zehDqS)}-c&o(@p;EROS9riv(>N&ul+?<pK`4nB}G?tZ8k{w4LWnWU*Nkg|`dOA5FuqIY~tZ^R{h_$WitPQ*4Xj;VM9i=Ywr?hV4!6D9EfP>7Q?1L{c;2PD*kCBn<h3ZYBZ4j(lc@i|tokp;}cnDMFx;C8H*!pCiXWMaFXp|UXsq`QVxyk2+7W8_CfHOyDUsh&4gekBdZd9|3M=RF`OGDaiwN}j@V70Q~<nHJTI2Vdo`pt&E9eNfQ^>?o*8%$+wo#~$D^MMR;MM)_6Xdtkt6EClPDEjNb(R8T?<{<Q{Q6`3ZrRV}{M%;ak9>6VE!#m&~6&!{|C)*#g7-sFtYSgo!(Jc`8bH~9x0D+5@XacK<zTU~*A`b<)}g(WwDmvYKP>_A0dk_wK7eC%yDpyJhQInBOEb<d#Es8?R@6(fuFY7pCc%@-pUjl}|k$_q3$ErJd*RB=BF8;3>0L?BDf`=g=of~TE3(8CN&T%Q7`RHQQ?fSv(#MJui<Ds^cu`M=fF25C;|KDK?7wF#Q8lPyeSFLBR^*HScO?6nguG2NnmLWHcbp&{B9)P=%{xb7oo7&&VlUU>Jbg9RjEqT$R|ryjjzIf|f&Sr6*@n;+6mL$S7U&BMJ3<Vsv`)+sm7Z5x*hde*{K{W)7w>|I5VN`mKT8g@@s*rOsIROXW7Rt(CjQqnl9*_;9QSO?l&BRGN{DR5rPy7i_*S8-2UW3r!`+iHDSS^Y5|Wqn*U1clqg_suscN#ldO`YK>oFGAT;<Y+2&hMm0LZB)EdA)HsX#EwF}Hq=7SFO2(U>U(P$0tb&CXEI-;d8oqzCc|N}{E&u<?d)P^8*{Tdg`;GPCYWlx*&9NN<LAdTu^El^4&RDO)5H1{{ORjwA7A_v=YC%W$Y8&E9)ruTByD)-Lp<uO$77fgZjBnL5^L?QH)nOR00p~KJJB0;&W3GufFgc!eIqFKv=TO2+)HJB?aeB-C)nsIA3D><?#eE>q^9R(?fo&TR;?>lGlh=3Pf^weZexae{F-GqPmLNIU#A`k_MVG|$!N?cIO|lMZpRUWOGVG`@_?jejMNzmQh-2qG4I()U0o15pLmcb0^CLK;hq#t@h?zQq3~#ng1pb~fiXM5`N2Hi<ke_kc8R=IK1|o}G(T(-tu*nXqiB?_d4R0GZm(&D`6c=xG<PDVX9;V+@v>sZ>VEa2?{8E`)RYN5j>y&9-@_}`f*(xbeePh~6JW4XI7fHswl`K=weCV$1V8w0MT43Q1a@i0ZdKU8ZpcB`)lyb^e6i<@?5IsOh?>!8Lg(zHqW+uMj+u?|S2tKK*13<pyA_h?SwNaqjIF4PBEPT+XHD}QG*3S~T38aqHsK<&9-?M?*m5Zth~EajKcm_It)cOX0ABPnZneDW8%5R8a0<=SoKJ9~ceBzGFl47@Zp)<m)RZ-MBdpi!i?G8PqwbuwJ{n|r<?)rGS0kFqzoPkp>Lb!K2wyNM$eBCz6Ko&y_@0w7H(-nOE_!I0kr`GyLxi<X?Tw^Xa0q46#m@R0HXXBiR4bA#q<~WYzZdHBFZ{w+Kl;w6|MB(D|L&Wt(x-p%%Rl~$-~F4FoPYRzt>-WQ)6c*3A3p!iuYUT~Z+-gCUw!`0FKf9}@uT6bSq^_%ZR1j1HXhOKhMl|w89Lo-VgN2_cZ=-kp$gRiy%yZ1alfNf4vZPmqoD<MT9bNjZH#mNn1MZd(DM;F{wh#-!z7%Ze9{Bw1RfZF`dj?;gKvHQ?(cv3n?L;Ww|_~uwQg{lWuz$RI@Ydyg5qzOKAIy3>oKpPPX*-0g21FVR*Lha=~_sP8Xmb<p#%;?Q!pLyFs*6~-m6Y-uwli=p}fY{4LR(7-V{t28vaZ3LF%b`UgJ-{bAP)ASIu#n?P&1#8qI>*XaXypVFc@yIb4Yo^}sk0AIpWa?3fx5tJID?8l#~r0{6?R=utox2XAU=$mJ$Io36c>C#Jno5t_|jU*AmAY(}RUSxcJ7cwbE_6>Cxbvlf8bxCNFlsS&?kBeHz_Xg&Ji2VdQWY84av5ijTT1sgc3%^uu&HIChKs7l1CkV^eW{WZ!$8#LKj55(hizw(Q14;{j{W*a+bei^0}_EtzbzJY)F>Jcw04B#vVJN#AS<yG%-j-Ewk89G253OLlC;$Af$2i~dK(1Qu<%$Kaz0S<YJmcQO?4<N#(p^Qh*%`#~Q=|}HKY|M}7Twq1_*!->Q>x@iAJ^yXqrn0kc0jP}<m<sFj8|C$HRx~z@VJlG9U*1!L3-FYoEp?#3W)y{eV8LyS0c=~i@v;m!a|Iga+sCdsYfWR7BsZ-v3>!w$1lA|AFXs1Gh5v~na+J6*+m4hJQB7Qw9u@K?)vS6Fo<hUPPJa#0iu9?}*u$mf8&#Ah0%+TVt6p27I^q@N1@Lfi={@Nb5u;}_AqwN0SbN1i=Gv*rFs$3nbJi~2Rs*+t*smZ`kKPPJ(*=~cvpg|=wsAm;qTb=nCRBt6XjVl1zF`J8Kz>^T;vDF`-g6F1sEQKd>#K>btO^P}eJJWVOK*B)Rh_g)raDbXG3t!x)I&0X1_kacDU4R@Uacupbz$)pwdCNBp4@dmp1<f;)`SrC(S`e-iUE-Ve4sa~iR|lja5q(jhmDP$ZN#5X9V@THN%d~3TThU~I<SJ;^#Dzy6+3DIu&>c8wfW{up8zIkikX`JADimzGNeMit?z+OXm_+O?hT83{X9cq28CMH?U^kjpq9hHDeg_r$9at!Ve<c6v)1NgzLa0=>QbGfSEuhIkqO?sk4CX}Lz8$9L=;w;H65<MsY)8s&Nr!0|K*%j{5U60HP^G><7)WQr3a0$uU#Y1?4+UUmQvB21pf*TH6UoSX(0ib`}I<F?{Qm-SN2yqzf{4IROzIVj21mn%i>n1N?ES+`g!!o;T1&)#;x%U8I30BkEnCA`oXRPHD(hB&CNEA-wt}bmO7VlK9;uk4Uw-hX3a2qotbwZrvcwr<*t^})&oDna1*hn#;*6QE<Kr2kCak-u8juP^Pg0D9&|>gv5Tr9zL3(kwYvK~PC?W>>OseVu#uP5h9&+uaDb*|lU3%XXfqe9Fuk2L4aC)K19kbs?JT5<n9>v8jw&Et&p47ESq$V)oyymCulayV+7+kKxCWvcnl8VLuXyoOl#nJZM~*Xe_qC+Yqh6)F@lmSPe2*+f&A>~PfI~w4^d9za(ns7}ojCm0`&iy2EjVKrsKd_oN5CX$m?ro-R%<T;v^2jcYDOZg-$H<cyY`TAkw8Su8-k3x<V>qFXn$m<H0=IJta4V~2rjjfx*Lw?#N(;w>;6Nc!3{P1c^dWZNOQ&ilvvS&J3c1l;ADb^Fe<9_x;TdBPyyX4in=cbj0WPm_@0_9fm|0bGj(>S+JLQ*-vhnPFA)Bo^v1Jy7_>~fYGjDrBR;xVGgt`7q48)SLiS!gW%JB8y-($e3JJ4Bs6|VN_FGuY#vNc{FKm|-p@k7Dp5KnmXs8M!d-b2FkK?r$X=1!ai3AM}wQ8!LuoCFrmU!htLEIb6=(89{=Mc4~frqB!m!6QTc&x_7n`p=JmUPQxhikU_K+UeuLtzB5N=uuoM)yLJhaLm*ddsE~)3YEi0fJ+x;Z^hi9WKddK4+Q`I*L=|>Mw>e{G0oDr$)4l)3FmnG3PYarY${*v%UdOKVc<uzj<=w@H{oEyfmOjz%36jB>(y#^^nA%!u#uIZm;tK$)zgH&ZX(;R|cgxZiQI5MLuZsHIFD;^)9iv7QX13PZjj^>><Q5lIPV3d+?NNg*Tbts`QA9z>eGpQscHYO-f}`(8^bU+^?QOG%8RL)*F`ow^u^rKdgX=1#8DVuG0-xEFH&lUdy>kc;SGsJWMb=kklalrNW%8LAd)p^Ss}Lzi2GbtIpQEYd8j8q^U0AP1I)X;cu#M_;}2no(&DE!Pu1YdBaU_jz>XO6|Gepvmek>M-R9@qpfFhy{ZvFk5$cX=k9;<N=#r7<)k)}{xR?t;0T<A4xH=hEpMhP{0a}o`B7oNMP&UR;A&PUG_2k7I~{0Mh!#o!Q?WRKT74DPIU2AyKZ*)C0lswI!g!<057dAyO`5dq(;KGv9!+M2fAhYkN0cpmzF^^SRsTjeEr?UWpm7ftVf+azv0cHYp(|)h6oT0*3#t)Hdg6>GMwk^w&gbncX};0wA2MDO+dOc=tLaVF63kw~J7MGVz6Z>lks#@ss-c++{jo4Km%3TIP{#f5v42o-H>?}`Jtt<v%k*524(7kfV*$I@!#JyE3fZOV$?`dBcHc>|@}ImCL1S!pQqED&5j=0`*R)4Q+H;OAs4&!euR*0-4A+8A$43oAMJ|rC*Q4}FkF(VyiuGKBSH80~w-5O&JMWf?N+rXiQ)^2jK`oyze~Ajv<2kdw#DY$-OI|fslufmu6IU=1$ePF9-&ms&HO~Ojb#Z^^4I=rQEAi9o@?ZVsFTejo)cF^`{+&<%$u#;O{NRg!@^w?Px#;;*TSK|j>-HvaT^2@VI?xttH#i(;J)35!HfQ-)S<HHBGA=l#Nkc#VWqtK$|Ne{L`)^<T%m47juYLQA@BT<vGa%19>Dju_@%SbcYKGb6%DO@mR$4!ca$6c<QB?L|8Jtn{>@PhT-a$U!uB&cS!v{3&!nB<z;|_ZAB0u2YBPU@P*{3U}!|hmD%4K-4jiPkv&E~0>v)3D1<`j*{dKEMtE~X6h8N<>wdid<F9$J`kT$W?Qs8n|jyRS(xr=Nb6zWm{j6n*%`Kl%LaKmF<(e{9dc#=`~?*Q9o1w}0lS-M9br)7QVJCs^B~M*mOX#;H(V1LNR+bz0sDK$9ju$_38%z(UQxJGHVLaE~{6AD^+2b+`+MoN=#kq8tywFZTHBH`F(BTB05}apQbnUoIA(^*n2_&zH~73*zg*G|dY!oWKq1Aru0zlaA%q6e>KKr9f+FLo8sZis!^`u=sDxs}e&Bk*Y`=yLv?hFl6;us3D}LHwCEbiF`Y%Q}0+hH)9ejsol2;AdOkA>#>Ac^{iuWs+(_^D&mJ%t&gTa8{FE|RsgMe&)%3C_7t&&ASY?VkBVBmlE~r6C%ght2$g1qsZqeaCxBy({zz^VcwT)aU40+Tu2vUn%IS$Njg5ltwVL^j*W}*O7)T(Exa(%`a1boiFFbxt^?8`V=g?tnZ=UY~Y%S;kiF(2yhX00#AX4#*8r!c2H=Pf~pr=1hEFPk?ULIIaCx-SlFy%dmNb~utnistuw{86f=phZ?(opx}-q3r@EOV-n>{(AZebf8&WRG}sXzQ!;8WmNn$9bxn5a0i`fAEj~7XxcGEd'

def build_paving(site, collection):
    # The outer edges overlap the surveyed road strips below their 0.78 m surface.
    stone = bpy.data.materials['广场 · 浅银灰花岗岩 · 雨后']
    def surface(name, ring, height):
        mesh = bpy.data.meshes.new(name)
        if sum(x*v-u*y for (x,y),(u,v) in zip(ring,ring[1:]+ring[:1])) < 0:
            ring = ring[::-1]
        mesh.from_pydata([(x,y,height) for x,y in ring], [], [list(range(len(ring)))])
        mesh.materials.append(stone)
        mesh.update()
        uv = mesh.uv_layers.new(name='PavingMeters')
        for loop in mesh.loops:
            x,y=ring[loop.vertex_index]
            uv.uv[loop.index].vector=(x/2,y/2)
        ob=bpy.data.objects.new(name,mesh)
        collection.objects.link(ob)

    surface('交行前庭 · 街角花岗岩铺装', site[:4]+[(345,744),(330,745),(294,748),(254,750),(256,667)], .53)
    surface('交行院落 · 散水地坪', site[3:]+[site[0],(282,657),(318,655),(347,702),(347,725)], .30)
    # Follow both carriageways through the junction and underneath the painted crossings.
    surface('东风路口 · 中央分隔带铺装', [(-374.82,889),(-49,819),(146,778),(182,774),(219,763),(244,757),(294,754),(332,752),(374.82,747),
                                      (374.82,753),(330,759),(295,761),(245,763),(220,767),(182,778),(146,782),(-49,823),(-374.82,894)], .53)
    surface('东风路口 · 西北人行道铺装', [(202,778),(217.5,774),(217.5,797),(207,799)], .53)
    surface('东风路口 · 东北人行道铺装', [(268,767),(293,764),(293,771),(278,774),(276,799),(267,799)], .53)
    bpy.context.view_layer.update()


def build_bank():
    import bpy, math, random, base64, zlib, json, struct, tempfile, os
    import numpy as np
    from mathutils import Vector
    from collections import defaultdict
    from math import sin,cos,pi
    PTS=[(283.751,669.176),(286.694,698.988),(317.590,724.891),(344.073,722.448),(342.601,704.853),(317.100,706.808),(316.119,696.545),(305.820,697.522),(303.368,667.710)]
    site=[Vector((a,b,0)) for a,b in PTS];U=Vector((0,0,1));X=Vector((1,0,0));Y=Vector((0,1,0))
    colname='花园路 · 交通银行钟楼'
    coll=bpy.data.collections.get(colname)
    if coll:
        for ob in list(coll.objects):
            data=ob.data;typ=ob.type;bpy.data.objects.remove(ob,do_unlink=True)
            if data and not data.users:
                if typ=='MESH':bpy.data.meshes.remove(data)
                if typ=='LIGHT':bpy.data.lights.remove(data)
    else:
        coll=bpy.data.collections.new(colname);bpy.context.scene.collection.children.link(coll)
    root=bpy.data.objects.new('交通银行 · 花园路钟楼',None);coll.objects.link(root)
    root['overture_id']='9366204d-d0de-4873-8069-c808887afa03';root['source']='East Asian Buildings, CC BY 4.0, Overture 2026-11-18'
    root['footprint_source']='East Asian Buildings, doi:10.5281/zenodo.8174931; existing 9-point outer perimeter.'
    root['原遥感楼高与采样']='CNBH-10m 2020，原足迹15个像元中值22.6米；本次按所提供的建筑规格重建立面与钟冠。'
    root['height_method']='按提供夜景参照与指定分段建模；高度设计值，非地面实测'
    root['bank_photo_reference']='用户提供建筑夜景；内装、后场、屋顶围护和背面窗格为模型补全。'
    root['品牌字形依据']='交通银行股份有限公司2023年度股东大会资料封面，https://www.hkexnews.hk/listedco/listconews/sehk/2024/0605/2024060501962_c.pdf'
    root['足迹XY']=json.dumps(PTS);root['总高米']=59.82
    vb=defaultdict(lambda:[[],[],[],[]])
    def mat(label,h,rough=.46,metal=.0,lum=0,alpha=1):
        name='交行钟楼 · '+label;m=bpy.data.materials.get(name) or bpy.data.materials.new(name);m.use_nodes=True
        c=[int(h[i:i+2],16)/255 for i in (0,2,4)];rgba=tuple(v/12.92 if v<.04045 else ((v+.055)/1.055)**2.4 for v in c)+(1,)
        m.diffuse_color=(*rgba[:3],alpha);bs=m.node_tree.nodes.get('Principled BSDF')
        for k,v in [('Base Color',rgba),('Roughness',rough),('Metallic',metal),('Emission Color',rgba),('Emission Strength',lum),('Alpha',alpha)]:bs.inputs[k].default_value=v
        return m
    granite=mat( '暖灰基座花岗岩','8D8580',.64,.05,.09)
    ash=mat('灰白石灰石墙体','A7B2C4',.63,.04,.20)
    fine=mat('浅米灰浮雕石','BBC1C9',.53,.07,.16)
    deep=mat('斜面分缝石','676A70',.76,.035,.07)
    warmback=mat('柱廊凹墙石材','B39271',.61,.025,.11)
    ledge=mat('蓝灰勒脚花岗岩','60646C',.63,.08,.06)
    join=mat('金属灰窗框','424954',.29,.51)
    graphite=mat('暗色青铜型材','363B42',.36,.68)
    glass=mat('双联办公窗','394C5A',.19,.39,.06)
    amberglass=mat('办公室暖光窗','AD997B',.30,.17,.47)
    blueglass=mat('高区内凹拱窗','4B6072',.19,.33,.25)
    groundglass=mat('入口烟色玻璃','354650',.18,.3,.11)
    lobby=mat('拱顶扇窗灰蓝玻璃','566B77',.23,.22,.14)
    leafglass=mat('入口双扇低反烟色玻璃','627888',.18,.16,.015,.52)
    innerwood=mat('内门烟熏青铜','554738',.48,.33)
    dressedarch=mat('冷灰青花岗岩拱券石','A8B9CC',.62,.07,.23)
    gold=mat('拉丝金色行徽字','D1A453',.31,.56,.37)
    gild=mat('缎金刻度','F3C56B',.33,.49,.82)
    clockmat=mat('冰蓝钟盘','5CAEE6',.40,.08,1.15)
    clockmat.node_tree.nodes.get('Principled BSDF').inputs['Emission Color'].default_value=(.18,.46,.72,1.)
    chapter=mat('钟面刻度衬环','74A6BA',.42,.08,.52)
    clockdark=mat('午夜蓝副钟圈','243A53',.35,.38,.21)
    minute=mat('深色钟针','263844',.27,.5,.10)
    copper=mat('青灰穹顶','7899A9',.44,.36,.36)
    copperrim=mat('穹顶咬缝青铜','A0B9BB',.36,.45,.24)
    slate=mat('石板灰屋面','526376',.64,.20,.21)
    coral=mat('珊瑚金檐槽','FFB4A0',.42,.1,1.17)
    amberled=mat('柱脚琥珀光','FFC269',.35,.10,1.66)
    ivory=mat('中高区暖白灯带','FFDB98',.36,.05,1.30)
    flutemat=mat('柱身开槽石材','C0B19A',.52,.05)
    blind=mat('窗内百叶','8F9390',.53,.19)
    def data(group,m,vs,fs,uvs=None,smooth=False):
        vv,ff,uu,ss=vb[group,m];i=len(vv);vv.extend(tuple(v) for v in vs)
        ff.extend(tuple(i+j for j in f) for f in fs);uu.extend(uvs if uvs is not None else [None]*len(fs));ss.extend([smooth]*len(fs))
    def box(g,m,c,l,w,h,d=X,n=Y):
        a,b,e=d*(l/2),n*(w/2),U*(h/2);c=Vector(c)
        vs=[c+i*a+j*b+k*e for k in [-1,1] for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        faces=[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
        if d.cross(n).z<0:faces=[f[::-1] for f in faces]
        data(g,m,vs,faces)
    def beam(g,m,a,b,r,endr=None,sides=8):
        a,b=Vector(a),Vector(b);axis=(b-a).normalized()
        v=axis.cross(U if abs(axis.z)<.94 else X).normalized();w=axis.cross(v);endr=r if endr is None else endr
        vs=[o+rad*(v*cos(k*2*pi/sides)+w*sin(k*2*pi/sides)) for o,rad in [(a,r),(b,endr)] for k in range(sides)]
        fs=[(i,(i+1)%sides,(i+1)%sides+sides,i+sides) for i in range(sides)]+[tuple(reversed(range(sides))),tuple(range(sides,sides*2))]
        data(g,m,vs,fs,smooth=True)
    def lathe(g,m,c,d,n,profile,sides=40,grooves=0):
        c=Vector(c);vs=[];fs=[];uv=[];lo=profile[0][1];hi=profile[-1][1]
        for r,z in profile:
            for i in range(sides):
                angle=2*pi*i/sides;radius=r
                if grooves:radius-=.063*(.5+.5*cos(angle*grooves))**1.65
                vs.append(c+radius*(cos(angle)*d+sin(angle)*n)+U*z)
        for j in range(len(profile)-1):
            for i in range(sides):
                a=j*sides+i;b=j*sides+(i+1)%sides;fs.append((a,b,b+sides,a+sides))
                uv.append([(i/sides,(profile[j][1]-lo)/(hi-lo)),((i+1)/sides,(profile[j][1]-lo)/(hi-lo)),((i+1)/sides,(profile[j+1][1]-lo)/(hi-lo)),(i/sides,(profile[j+1][1]-lo)/(hi-lo))])
        fs.extend([tuple(reversed(range(sides))),tuple(range((len(profile)-1)*sides,len(profile)*sides))]);uv.extend([None,None])
        data(g,m,vs,fs,uv,True)
    def segment_frame(p1,p2):
        d=(p2-p1).normalized();return p1,d,Vector((-d.y,d.x,0)),(p2-p1).length
    def q(frame,s,n,z):p,d,t,_=frame;return p+d*s+t*n+U*z
    def bx(f,g,m,s,n,z,l,w,h):box(g,m,q(f,s,n,z),l,w,h,f[1],f[2])
    def solid(f,g,m,profile,n0,n1):
        area=sum(profile[i][0]*profile[(i+1)%len(profile)][1]-profile[(i+1)%len(profile)][0]*profile[i][1] for i in range(len(profile)))
        if area<0:profile=list(reversed(profile))
        count=len(profile);vv=[q(f,s,n,z) for n in (n0,n1) for s,z in profile]
        ff=[tuple(range(count)),tuple(reversed(range(count,count*2)))]+[((i+1)%count,i,i+count,(i+1)%count+count) for i in range(count)]
        data(g,m,vv,ff)
    def ring(f,g,m,s,z,r0,r1,n0,n1,a=0,b=2*pi,steps=40,gaps=False):
        for j in range(steps):
            a0=a+(b-a)*(j+(.018 if gaps else 0))/steps;a1=a+(b-a)*(j+1-(.018 if gaps else 0))/steps
            solid(f,g,m,[(s+rad*cos(ang),z+rad*sin(ang)) for rad,ang in [(r0,a0),(r1,a0),(r1,a1),(r0,a1)]],n0,n1)
    def disk(f,g,m,s,z,rad,n0,n1,steps=64):
        solid(f,g,m,[(s+rad*cos(i*2*pi/steps),z+rad*sin(i*2*pi/steps)) for i in range(steps)],n0,n1)
    frames=[segment_frame(p,site[(i+1)%len(site)]) for i,p in enumerate(site)]
    def inner(poly,offset):
        result=[];count=len(poly)
        for i,p in enumerate(poly):
            prev=(p-poly[(i-1)%count]).normalized();nxt=(poly[(i+1)%count]-p).normalized()
            n1=Vector((-prev.y,prev.x,0));n2=Vector((-nxt.y,nxt.x,0));mix=n1+n2
            result.append(p-mix*(offset/max(.09,1+n1.dot(n2))))
        return result
    def slab(poly,off0,off1,z0,z1,g,m,cap=True):
        aa=inner(poly,off0) if off0 else poly;bb=inner(poly,off1) if off1 else poly;num=len(poly)
        vv=[p+U*z0 for p in aa]+[p+U*z1 for p in bb]
        ff=[(i,i+num,num+(i+1)%num,(i+1)%num) for i in range(num)]
        if cap:ff.extend([tuple(range(num)),tuple(reversed(range(num,2*num)))])
        data(g,m,vv,ff)
    def course(poly,z,profile,g):
        for (o1,h1,_),(o2,h2,m) in zip(profile,profile[1:]):
            if abs(o1-o2)+abs(h1-h2)>.0005:slab(poly,o1,o2,z+h1,z+h2,g,m,False)
    def dressed(f,g,m,a,b,front,depth,z0,z1,unit=.75):
        # Staggered deep-cut joints are separate falls in the ashlar face.
        if b-a<.05 or z1<=z0:return
        bx(f,g,deep,(a+b)/2,front-depth*.5-.055,(z0+z1)/2,b-a,depth,z1-z0)
        rows=max(1,round((z1-z0)/unit));height=(z1-z0)/rows
        for j in range(rows):
            count=max(1,round((b-a)/(2.32 if j%2 else 2.86)));length=(b-a)/count
            for i in range(count):
                bx(f,g,m,a+(i+.5)*length,front-.042,z0+(j+.5)*height,length-.026,.085,height-.029)
    def arched(f,g,m,s,z0,sp,r,n0,n1):
        profile=[(s-r,z0),(s+r,z0)]+[(s+r*cos(i*pi/30),sp+r*sin(i*pi/30)) for i in range(31)]
        solid(f,g,m,profile,n0,n1)
    def archbay(f,g,s,w,z0,sp,r,cap,front,back,main=False,high=False):
        a=s-w/2;b=s+w/2;top=sp+r
        wall=granite if main or z0<10 else ash
        thickness=.37 if main else .23
        dressed(f,g,wall,a,s-r,front,thickness,z0,cap,.78 if main else 1.02)
        dressed(f,g,wall,s+r,b,front,thickness,z0,cap,.78 if main else 1.02)
        # Wall above the arch with a hollow opening through the stone thickness.
        for j in range(28):
            t0=j*pi/28;t1=(j+1)*pi/28
            x0=s+r*cos(t0);x1=s+r*cos(t1);h0=sp+r*sin(t0);h1=sp+r*sin(t1)
            solid(f,g,wall,[(x0,h0),(x1,h1),(x1,cap),(x0,cap)],front-thickness,front)
        for side in [-1,1]:
            bx(f,g,wall,s+side*(r+.094),(front+back)*.5,(z0+sp)*.5,.19,front-back,sp-z0)
            bx(f,g,fine,s+side*(r+.13),front+.086,(z0+sp)*.5,.29,.22,sp-z0)
            bx(f,g,fine,s+side*(r+.14),front+.112,sp-.10,.45,.31,.23)
        ring(f,g,granite if main else ash,s,sp,r,r+.15,back,front,0,pi,32)
        ring(f,g,dressedarch if main else fine,s,sp,r,r+(.40 if main else .26),front-.01,front+.14,0,pi,19,True)
        ring(f,g,ledge,s,sp,r+.40 if main else r+.26,r+.47 if main else r+.32,front,front+.07,0,pi,28)
        if high:
            for side in [-1,1]:
                bx(f,g,fine,s+side*(r+.27),front+.13,sp-.135,.60,.35,.17)
                bx(f,g,granite,s+side*(r+.27),front+.12,sp-.27,.49,.28,.105)
        if main:
            solid(f,g,dressedarch,[(s-.17,top-.035),(s+.17,top-.035),(s+.34,top+.57),(s-.34,top+.57)],front-.02,front+.25)
        # The glass really sits behind the soffit, with a fanlight and radial bronze glazing bars.
        win=blueglass if high else (lobby if main else groundglass)
        arched(f,g,win,s,sp-.06 if main else z0+.09,sp,r-.07,back-.08,back)
        if main:
            # The lobby has two individually glazed, framed door leaves and two sidelight panels.
            # A second room and its inner portals are visible through the smoked outer glass.
            clearwidth=r-.13;doorhalf=1.37;transom=z0+2.68
            rear=back-1.71
            bx(f,g,innerwood,s,rear-.05,(z0+sp)*.5,2*clearwidth+.18,.14,sp-z0+.08)
            bx(f,g,ledge,s,(rear+back)*.5,z0+.033,2*r+.07,back-rear,.075)
            bx(f,g,granite,s,(rear+back)*.5,sp-.04,2*r+.07,back-rear,.11)
            for sign in [-1,1]:
                bx(f,g,deep,s+sign*(r-.05),(rear+back)*.5,(sp+z0)*.5,.12,back-rear,sp-z0)
                xx=s+sign*doorhalf/2
                bx(f,g,groundglass,xx,rear+.04,(z0+transom)*.5,.93,.08,transom-z0-.04)
                bx(f,g,leafglass,xx,back+.035,(z0+transom)*.5,doorhalf-.093,.021,transom-z0-.12)
                for edge in [-.5,.5]:bx(f,g,graphite,xx+edge*doorhalf,back+.06,(z0+transom)*.5,.078,.15,transom-z0)
                bx(f,g,graphite,xx,back+.075,z0+.16,doorhalf,.11,.23)
                bx(f,g,graphite,xx,back+.075,transom-.055,doorhalf,.11,.10)
                fixed=(clearwidth-doorhalf-.08)
                bx(f,g,leafglass,s+sign*(doorhalf+.5*fixed+.045),back+.030,(z0+sp)*.5,fixed,.025,sp-z0-.10)
                bx(f,g,gold,xx-sign*.43,back+.20,z0+1.22,.052,.075,.62)
                for h in (.97,1.47):bx(f,g,graphite,xx-sign*.43,back+.135,z0+h,.055,.15,.055)
                bx(f,g,granite,s+sign*(r+.47),back-1.04,3.22,.095,1.48,.14)
                bx(f,g,fine,s+sign*(r+.51),front+.04,2.35,.37,.29,2.97)
                bx(f,g,granite,s+sign*(r+.51),front+.06,.94,.55,.34,.32)
                bx(f,g,fine,s+sign*(r+.51),front+.06,3.89,.52,.34,.19)
            bx(f,g,groundglass,s,back+.001,(sp+transom)*.5,doorhalf*2,.043,sp-transom-.09)
            bx(f,g,graphite,s,back+.10,transom,doorhalf*2+.19,.17,.13)
            bx(f,g,ledge,s,front-.46,z0+.045,2*r-.04,.85,.09)
            bx(f,g,graphite,s,back+.06,z0+.065,2*r-.11,.22,.10)
        bx(f,g,graphite,s,back+.05,sp,w*.0+2*r-.13,.105,.14)
        for dx in (() if main else (-.48,0,.48)):
            h=math.sqrt(max(0,r*r-(dx*r)**2))
            bx(f,g,join,s+dx*r,back+.061,z0+(sp+h-z0)*.5,.080,.116,sp+h-z0-.09)
        for zz in ([] if main else [z0+.61,z0+1.90,z0+3.24]):
            if zz<sp:bx(f,g,join,s,back+.06,zz,2*r-.14,.13,.075)
        if main:
            for steps in range(1,8):
                ang=steps*pi/8
                beam(g,join,q(f,s,back+.085,sp),q(f,s+cos(ang)*(r-.11),back+.085,sp+sin(ang)*(r-.11)),.038,sides=6)

    def rect(f,g,s,w,z0,z1,front,back,m,pair=True,stone=ash,lit=False):
        # Two physically separate panes, with stone sills, bronze meeting rails and deep reveals.
        height=z1-z0
        bx(f,g,m,s,back,(z0+z1)*.5,w,.105,height)
        for side in [-1,1]:
            bx(f,g,stone,s+side*(w*.5+.043),(front+back)*.5,(z1+z0)*.5,.086,front-back,height)
            bx(f,g,join,s+side*(w*.5-.039),back+.068,(z1+z0)*.5,.073,.115,height-.05)
        bx(f,g,stone,s,(front+back)/2,z1+.047,w+.12,front-back,.093)
        bx(f,g,fine,s,(front+back)/2+.037,z0-.057,w+.22,front-back+.11,.11)
        bx(f,g,join,s,back+.078,z0+height*.71,w,.13,.068)
        if pair:bx(f,g,graphite,s,back+.103,(z0+z1)*.5,.12,.16,height)
        if lit:
            for j in range(3):bx(f,g,blind,s,back+.073,z1-.095-j*.10,w-.15,.048,.046)
    def office(f,g,s,w,z0,z1,front,back,center=False,lit=False):
        stone=warmback if center else ash;ww=w*(.54 if center else .57)
        sill=z0+.59;head=z1-.37
        bx(f,g,stone,s,front-.17,(z0+sill)/2,w,.34,sill-z0)
        bx(f,g,stone,s,front-.17,(z1+head)/2,w,.34,z1-head)
        for side in [-1,1]:
            bx(f,g,stone,s+side*(ww*.5+(w-ww)*.25),front-.19,(sill+head)*.5,(w-ww)*.5,.38,head-sill)
        rect(f,g,s,ww,sill,head,front,back,amberglass if lit else glass,True,stone,lit)
        if center:
            bx(f,g,fine,s,front+.036,z0+.40,ww+.32,.19,.08)
    facade=frames[1];L=facade[3];rng=random.Random(419)
    build_paving(PTS,coll)
    edge=2.65
    first=edge+1.35
    col_stations=[first+i*(L-2*first)/6 for i in range(7)]
    slab(site,0,0,.0,.52,'原位九点花岗岩基座',ledge)
    slab(site,.02,.20,.52,.78,'原位九点花岗岩基座',granite)
    for i,f in enumerate(frames):
        length=f[3];g='主立面三座拱券门厅' if i==1 else '侧翼入口及基座石作'
        if i == 3:
            # The service wing supplies this entire elevation, including its recessed backing.
            continue
        if i==1:
            width=length/3
            for j in range(3):archbay(f,g,(j+.5)*width,width,.78,4.48,3.43,11.05,-.42,-2.1,True)
        elif i in [0,2]:
            count=max(3,round(length/5.9));width=length/count
            for j in range(count):archbay(f,g,(j+.5)*width,width,.78,4.12,min(1.79,width*.32),10.97,-.46,-1.34)
        else:
            count=max(1,round(length/4.8));width=length/count
            for j in range(count):
                s=(j+.5)*width;ww=width*.54;head=8.61;base=1.76
                for u in [-1,1]:dressed(f,g,granite,s+u*(width+ww)/4-(width-ww)/4,s+u*(width+ww)/4+(width-ww)/4,-.46,.28,.78,10.98,1.03)
                bx(f,g,granite,s,-.64,(.78+base)/2,ww,.36,base-.78);bx(f,g,granite,s,-.64,(10.98+head)/2,ww,.36,10.98-head)
                rect(f,g,s,ww,base,head,-.46,-1.06,groundglass)
        g='凹廊内六层双联窗' if i==1 else '翼楼六层双联窗'
        if i==1:
            step=col_stations[1]-col_stations[0]
            for side in [-1,1]:
                ss=edge*.5 if side<0 else length-edge*.5
                bx(f,g,ash,ss,-.97,22.30,edge,1.12,21.97)
                bx(f,g,granite,ss,-.398,22.31,edge-.09,.042,21.79)
                bx(f,g,ash,edge if side<0 else length-edge,-2.46,22.30,.20,3.03,21.96)
            for k in range(6):
                bot=11.39+k*(22/6);top=bot+22/6
                for j in range(6):
                    office(f,g,.5*(col_stations[j]+col_stations[j+1]),step,bot,top,-4.00,-4.67,True,(j+k*2)%5 in [1,2])
            for s in ((first+edge)/2,length-(first+edge)/2):
                bx(f,g,warmback,s,-4.17,22.39,first-edge,.34,22.)
            bx(f,g,warmback,length/2,-2.3,33.37,length-2*edge,3.44,.23)
            bx(f,g,ivory,length/2,-2.88,33.24,length-2*edge-.41,.22,.05)
        else:
            cols=max(1,round(length/(4.15 if i in [0,2] else 4.62)));step=length/cols
            for k in range(6):
                lo=11.39+k*(22/6)
                for j in range(cols):office(f,g,(j+.5)*step,step,lo,lo+22/6,-.55,-1.31,False,rng.random()<.16)
        # Tall square-zone arcade all the way around the bevel and both actual corner returns.
        g='两层通高拱窗与双联壁柱';narc=9 if i==1 else max(1,round(length/(4.05 if i in (0,2) else 4.8)))
        sw=length/narc
        for j in range(narc):
            s=(j+.5)*sw;r=min(1.35,.31*sw)
            bx(f,g,ash,s,-.76,33.87,sw,.40,.94)
            archbay(f,g,s,sw,34.32,39.08,r,41.74,-.72,-1.65,high=True)
            for side in [-1,1]:
                xx=s+side*(sw/2-.22)
                bx(f,g,fine,xx,-.515,37.48,.19,.27,6.48)
                bx(f,g,granite,xx,-.498,34.42,.32,.33,.23)
                bx(f,g,gild,xx,-.48,40.67,.27,.28,.11)
            if i in (0,1,2):bx(f,g,ivory,s,-.61,34.38,sw*.44,.11,.065)
    slab(site,.42,.56,11.10,11.40,'银行层间楼板',ash)
    course(site,11.,[(.56,-.32,deep),(.22,-.21,granite),(.17,-.10,fine),(.08,.04,fine),(.07,.11,amberled),(.03,.19,granite),(.26,.32,granite)],'首层三叠金色古典檐口')
    slab(site,.49,.46,33.38,33.60,'银行层间楼板',ash)
    course(site,33.48,[(.60,-.28,ash),(.32,-.18,fine),(.18,-.08,gold),(.15,.02,fine),(.12,.10,amberled),(.36,.20,deep)],'柱廊顶部梁与檐槽')
    course(site,41.75,[(.62,-.43,ash),(.42,-.33,fine),(.35,-.20,deep),(.20,-.12,fine),(.16,.0,coral),(.07,.10,fine),(.06,.22,granite),(.15,.28,coral),(.44,.43,slate)],'通圈折线重檐及珊瑚金灯线')
    slab(site,.43,.41,42.03,42.15,'屋顶石板与防水翻沿',slate)
    # The seven fluted shafts have entasis, a separately moulded Attic base and a two-tier acanthus capital.
    d,n=facade[1],facade[2]
    for idx,s in enumerate(col_stations):
        c=q(facade,s,-1.66,0);g='七根巨柱 · 科林斯柱 '+str(idx+1)
        box(g,granite,c+U*11.58,2.30,2.30,.38,d,n);box(g,fine,c+U*11.85,2.12,2.12,.17,d,n)
        lathe(g,granite,c,d,n,[(1.04,11.92),(1.055,12.02),(.94,12.11),(1.0,12.18),(.97,12.26),(.82,12.34),(.86,12.49),(.805,12.57)],48)
        lathe(g,flutemat,c,d,n,[(.82,12.53),(.824,12.74),(.817,15.01),(.809,17.90),(.789,21.89),(.757,26.18),(.713,29.89),(.71,30.09)],144,24)
        lathe(g,fine,c,d,n,[(.71,30.02),(.77,30.07),(.79,30.14),(.76,30.22),(.78,30.32),(.86,30.74),(1.02,31.28),(1.09,31.66),(1.02,31.77)],56)
        # Acanthus leaves fold along their midrib, with exposed serrated edges and rolled-out tips.
        for tier in (0,1):
            for j in range(12):
                a=2*pi*(j+.5*tier)/12;R=d*cos(a)+n*sin(a);T=-d*sin(a)+n*cos(a)
                basez=30.19+.41*tier;vs=[]
                for u,(h,w,r) in enumerate([(0,.058,.75),(.20,.14,.81),(.36,.20,.86),(.44,.136,.88),(.52,.22,.91),(.61,.152,.95),(.71,.165,.99),(.82,.073,1.065),(.82,.022,1.13)]):
                    q0=c+R*(r+.075-.019*tier)+U*(basez+h)
                    vs += [q0-w*T,q0+.058*R+U*.012,q0+w*T]
                fs=[]
                for k in range(8):
                    i=k*3;fs.extend([(i,i+1,i+4,i+3),(i+1,i+2,i+5,i+4)])
                data(g,fine,vs,fs)
        # Paired stone spiral volutes and lateral corner leaves beneath the carved square abacus.
        for j in range(4):
            a=j*pi/2;R=d*cos(a)+n*sin(a);T=-d*sin(a)+n*cos(a)
            for side in [-1,1]:
                cc=c+R*.87+T*side*.62+U*31.46
                prev=None
                for k in range(15):
                    t=k/14;ph=t*1.55*2*pi-.64;rr=.28*(1-.81*t)
                    p=cc+T*side*cos(ph)*rr+U*sin(ph)*rr
                    if prev is not None:beam(g,fine,prev,p,.056,sides=6)
                    prev=p
        box(g,fine,c+U*31.85,2.31,2.31,.20,d,n);box(g,granite,c+U*32.04,2.42,2.42,.16,d,n)
        box(g,fine,c+U*32.23,2.43,2.43,.18,d,n);box(g,warmback,c+U*32.68,2.14,2.03,.74,d,n)
        ld=bpy.data.lights.new('交行钟楼 · 2700K柱底投光 '+str(idx+1),'SPOT');ld.energy=900;ld.color=(1,.56,.21);ld.spot_size=math.radians(22);ld.spot_blend=.66;ld.shadow_soft_size=.17
        ob=bpy.data.objects.new(ld.name,ld);coll.objects.link(ob);ob.parent=root
        pos=q(facade,s,-.83,11.72);ob.location=pos;ob.rotation_euler=(q(facade,s,-1.73,27)-pos).to_track_quat('-Z','Y').to_euler();ob['色温']=2750
    def office_wash():
        name='交行钟楼 · 柱廊原生琥珀光照图';img=bpy.data.images.get(name)
        if img:return img
        w,h=256,256;yy,xx=np.indices((h,w),dtype='f');u=(xx+.5)/w;v=1-(yy+.5)/h
        front=np.maximum(0,np.cos((u-.25)*2*pi));raking=(.15+.85*front**.64)*(.25+.83/(1+(v/.32)**2))
        channel=np.array([1.,.47,.111]);linear=.72*raking[...,None]*channel
        rgb=(np.where(linear<=.00313,12.92*linear,1.055*linear**(1/2.4)-.055).clip(0,1)*255).astype('u1')
        def chunk(t,raw):return struct.pack('>I',len(raw))+t+raw+struct.pack('>I',zlib.crc32(t+raw)&0xffffffff)
        raw=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(b''.join(b'\0'+a.tobytes() for a in rgb),9))+chunk(b'IEND',b'')
        tmp=tempfile.NamedTemporaryFile(suffix='.png',delete=False)
        try:
            tmp.write(raw);tmp.close();img=bpy.data.images.load(tmp.name);img.name=name;img.pack();img.filepath='//Bank-colonnade-emission.png'
        finally:
            if os.path.exists(tmp.name):os.unlink(tmp.name)
        return img
    img=office_wash();nt=flutemat.node_tree;bs=nt.nodes.get('Principled BSDF')
    tex=next((nd for nd in nt.nodes if nd.type=='TEX_IMAGE'),None) or nt.nodes.new('ShaderNodeTexImage');tex.image=img;nt.links.new(tex.outputs['Color'],bs.inputs['Emission Color']);bs.inputs['Emission Strength'].default_value=1.58
    for k in range(7):
        ss=2.74+(L-5.48)*k/6;pos=q(facade,ss,-.26,33.91)
        ld=bpy.data.lights.new('交行钟楼 · 高区3500K掠射 '+str(k+1),'SPOT')
        ld.energy=285;ld.color=(1,.73,.47);ld.spot_size=math.radians(25);ld.spot_blend=.74;ld.shadow_soft_size=.12
        ob=bpy.data.objects.new(ld.name,ld);coll.objects.link(ob);ob.parent=root;ob.location=pos
        ob.rotation_euler=(q(facade,ss,-.88,39.67)-pos).to_track_quat('-Z','Y').to_euler();ob['色温']=3500
    # Two central terraced attic stages. Their gables and actual openings carry around the roof.
    center=q(facade,L/2,-8.35,0)
    def rectfoot(c,dr,nm,length,width):
        return [c+dr*s+nm*h for s,h in [(-length/2,width/2),(length/2,width/2),(length/2,-width/2),(-length/2,-width/2)]]
    for stage,(fc,l,dep,z0,z1) in enumerate([(center+n*.62,28.9,11.9,42.13,45.62),(center+n*.28,18.7,9.9,45.60,49.13)]):
        poly=rectfoot(fc,d,n,l,dep);g='退台山花 · '+str(stage+1)
        for j,base in enumerate(poly):
            f=segment_frame(base,poly[(j+1)%4]);ll=f[3]
            count=5 if stage==0 and j in (0,2) else 3 if j in (0,2) else 2
            for k in range(count):
                sw=ll/count;ss=(k+.5)*sw
                if j==0 and abs(k-(count-1)/2)>.4:
                    archbay(f,g,ss,sw,z0+.18,z0+1.06,min(.80,.24*sw),z1-.25,-.15,-.72,False,True)
                else:
                    bx(f,g,ash,ss,-.27,(z0+z1-.008)/2,sw,.50,z1-z0-.008)
                    if j:
                        bx(f,g,deep,ss,-.012,z0+.63,sw-.15,.02,.027)
            if j==0:
                for loc in [-.44,.44]:bx(f,g,fine,ll*(.5+loc),-.004,(z0+z1)*.5,.28,.17,z1-z0-.14)
        slab(poly,.07,.04,z1-.23,z1,g,slate)
        course(poly,z1,[(.25,-.27,ash),(.09,-.19,fine),(.04,-.10,coral),(.0,.0,granite),(.16,.11,coral)],g)
        for x in [-1,1]:
            c=fc+d*x*(l/2-.49)+n*(dep/2-.52)
            lathe(g,granite,c,d,n,[(.37,z1+.08),(.34,z1+.25),(.28,z1+.33),(.22,z1+.61),(.085,z1+.95)],16)
    # The vertical triple slot motif ties both setback faces to the clock tower.
    for j in [-1,0,1]:
        s=L/2+j*1.22
        for z0,z1,off in [(42.21,45.59,-1.704),(45.76,49.18,-3.105)]:
            bx(facade,'山花正中三道竖槽',graphite,s,off,(z0+z1)/2,.83,.23,z1-z0)
            bx(facade,'山花正中三道竖槽',join,s-.39,off+.14,(z0+z1)/2,.050,.07,z1-z0)
            bx(facade,'山花正中三道竖槽',join,s+.39,off+.14,(z0+z1)/2,.050,.07,z1-z0)
    # Square four-faced clock block, with local fronts oriented toward the outward cardinal of the building.
    sqft=rectfoot(center,d,n,8.62,8.62);clock_r=1.86
    for i,base in enumerate(sqft):
        frame=segment_frame(base,sqft[(i+1)%4]);w=frame[3];g='方钟塔 · 第'+str(i+1)+'钟面'
        bx(frame,g,slate,w/2,-.25,51.99,w,.49,5.62)
        bx(frame,g,deep,w/2,-.011,51.99,5.43,.21,4.63)
        for sx in [.38,w-.38]:
            bx(frame,g,ash,sx,.045,51.95,.48,.44,5.27);bx(frame,g,fine,sx,.12,49.64,.67,.53,.22)
            bx(frame,g,fine,sx,.12,54.52,.68,.55,.25)
            for dx in [-.112,.112]:bx(frame,g,granite,sx+dx,.275,52.09,.051,.055,4.23)
        disk(frame,g,clockdark,w/2,51.99,clock_r+.28,.13,.21)
        ring(frame,g,gold,w/2,51.99,clock_r+.13,clock_r+.24,.19,.39,steps=64)
        disk(frame,g,clockmat,w/2,51.99,clock_r+.10,.20,.30)
        # A frosted chapter ring contrasts with the dark hour and minute indices.
        ring(frame,g,chapter,w/2,51.99,clock_r*.79,clock_r*.965,.309,.322,steps=64)
        ring(frame,g,gild,w/2,51.99,clock_r*.98,clock_r*1.012,.32,.36,steps=64)
        ring(frame,g,gold,w/2,51.99,clock_r*.78,clock_r*.792,.315,.33,steps=64)
        for j in range(60):
            a=j*2*pi/60
            radial=(sin(a),cos(a));tangent=(cos(a),-sin(a))
            is_hour=j%5==0;inr=clock_r*(.784 if is_hour else .916);our=clock_r*(.973 if is_hour else .958)
            wid=(.10 if is_hour else .019)
            coords=[(w/2+rr*radial[0]+u*wid*tangent[0],51.99+rr*radial[1]+u*wid*tangent[1]) for rr,u in [(inr,-1),(our,-1),(our,1),(inr,1)]]
            solid(frame,g,minute,coords,.325,.404 if is_hour else .35)
        for turn,rr,wide in [(-54,.98,.106),(60,1.50,.070)]:
            # Seen from outside the clock reads 10:10. Its dark lance hands have a restrained gilt spine.
            ang=math.radians(turn);sx=-sin(ang);cz=cos(ang);tx=cos(ang);tz=sin(ang)
            def hand(m,thick,len_,near,far):
                pts=[(w/2+t*sx+thick*lg*tx,51.99+t*cz+thick*lg*tz) for t,lg in [(-.24,0),(.10,-1),(len_*.76,-.67),(len_,0),(len_*.76,.67),(.10,1)]]
                solid(frame,g,m,pts,near,far)
            hand(gild,wide,rr,.418,.469);hand(minute,wide*.74,rr*.94,.470,.484)
        disk(frame,g,gold,w/2,51.99,.13,.485,.54,24)
    slab(sqft,.03,.01,54.66,54.89,'钟塔顶檐',granite)
    course(sqft,54.87,[(.19,-.19,slate),(.09,-.13,fine),(.0,-.05,coral),(.0,.04,granite),(.15,.12,coral)],'钟塔顶檐')
    # Octagonal drum, ornamental round lights and the copper-clad curved dome below the finial.
    drum=rectfoot(center,d,n,7.72,7.72)
    octp=[center+3.86*(d*cos(pi*.125-i*pi/4)+n*sin(pi*.125-i*pi/4)) for i in range(8)]
    slab(octp,0,.12,54.88,55.09,'八角鼓座',slate);slab(octp,.13,.13,55.09,56.16,'八角鼓座',copper);slab(octp,.12,.02,56.16,56.36,'八角鼓座',copperrim)
    for j,p in enumerate(octp):
        f=segment_frame(p,octp[(j+1)%8]);s=f[3]/2
        disk(f,'鼓座圆窗与铜拱框',clockdark,s,55.68,.39,.026,.064,32)
        ring(f,'鼓座圆窗与铜拱框',copperrim,s,55.68,.31,.422,.061,.12,steps=32)
        bx(f,'鼓座圆窗与铜拱框',copperrim,s,.128,55.68,.039,.06,.67)
    dome=[(3.56,56.23),(3.64,56.41),(3.51,56.70),(3.29,57.02),(3.02,57.40),(2.60,57.81),(2.10,58.15),(1.49,58.43),(.86,58.60),(.33,58.71)]
    lathe('灰青色铜穹顶与径向铜缝',copper,center,d,n,dome,72)
    for j in range(20):
        dr=cos(j*pi/10)*d+sin(j*pi/10)*n
        for (r1,z1),(r2,z2) in zip(dome,dome[1:]):
            beam('灰青色铜穹顶与径向铜缝',copperrim,center+dr*(r1+.018)+U*z1,center+dr*(r2+.018)+U*z2,.034,sides=5)
    lathe('穹顶尖饰',copperrim,center,d,n,[(.38,58.69),(.34,58.81),(.19,58.89),(.21,59.02),(.09,59.15),(.035,59.63),(.012,59.82)],32)
    for side in [-1,1]:
        lamp=bpy.data.lights.new('交行钟楼 · 冠顶柔光 '+str(side),'SPOT')
        lamp.energy=275;lamp.color=(.52,.68,1.0);lamp.spot_size=math.radians(62);lamp.spot_blend=.76;lamp.shadow_soft_size=.42
        ob=bpy.data.objects.new(lamp.name,lamp);coll.objects.link(ob);ob.parent=root
        p=center+side*d*3.12+n*3.30+U*54.98;aim=center+side*d*.82+n*1.12+U*57.96
        ob.location=p;ob.rotation_euler=(aim-p).to_track_quat('-Z','Y').to_euler()
    # Light-toned vertical service annexe at the east extremity, nested within the original nine-point lot.
    f=frames[3];ll=f[3];g='东端浅白竖向附楼'
    bx(f,g,ash,ll/2,-.83,(.78+41.75)/2,ll,.40,41.75-.78)
    for ss in [ll*.16,ll*.84]:
        bx(f,g,fine,ss,-.21,19.89,ll*.30,.38,38.52)
        for k in range(13):bx(f,g,deep,ss,-.008,1.86+2.84*k,ll*.30-.04,.013,.032)
    bx(f,g,join,ll*.50,-.46,20.16,ll*.35,.16,35.65)
    for k in range(13):bx(f,g,granite,ll*.50,-.31,2.67+2.70*k,ll*.34,.18,.13)
    geology=json.loads(bpy.context.scene.get('bank_9366204d_original_geo','{}'))
    for key in ['source','sampled_height_m','pixel_count']:
        if key in geology:root[key]=geology[key]
    if 'height_source' in geology:root['原始足迹估高来源']=geology['height_source']
    # Geometric extrusion of the bank's own vector wordmark and emblem from its public filing.
    payload=json.loads(zlib.decompress(base64.b85decode(LOGOTYPE.encode())))
    XY,contours,triangles=payload
    xs=[pt[0] for pt in XY];ys=[pt[1] for pt in XY];midX=(min(xs)+max(xs))/2;midY=(min(ys)+max(ys))/2;scale=14.85/(max(xs)-min(xs))
    pos=[(L/2-(xx-midX)*scale,9.59-(yy-midY)*scale) for xx,yy in XY]
    vv=[q(facade,s,offset,z) for offset in [-.290,-.103] for s,z in pos];num=len(pos);ff=[]
    for f in triangles:
        a,b,c=f;pa,pb,pc=vv[a],vv[b],vv[c]
        if (pb-pa).cross(pc-pa).dot(n)<0:b,c=c,b
        ff.extend([(a+num,b+num,c+num),(c,b,a)])
    for loop in contours:
        for i,a in enumerate(loop):
            b=loop[(i+1)%len(loop)];ff.append((a,b,b+num,a+num))
    data('正门 · 金属交通银行 BANK OF COMMUNICATIONS 凸字及行徽',gold,vv,ff)
    for idx,(g,m) in enumerate(vb):
        verts,faces,uvs,smooth=vb[g,m]
        xyz=np.asarray(verts,dtype='f8');xy=xyz[:,:2];inside=np.zeros(len(xy),dtype=bool)
        for a,b in zip(PTS,PTS[1:]+PTS[:1]):
            ax,ay=a;bx_,by=b;dy=by-ay
            if abs(dy)>.00001:inside^=((ay>xy[:,1])!=(by>xy[:,1]))&(xy[:,0]<(bx_-ax)*(xy[:,1]-ay)/dy+ax)
        ch=np.flatnonzero(~inside)
        if len(ch):
            positions=xy[ch];best=np.full(len(ch),1.e10);project=positions.copy()
            for a,b in zip(PTS,PTS[1:]+PTS[:1]):
                a=np.asarray(a);v=np.asarray(b)-a;denom=v@v;t=np.clip(((positions-a)@v)/denom,0,1)
                nearest=a+t[:,None]*v;dist=np.square(nearest-positions).sum(axis=1);ok=dist<best
                project[ok]=nearest[ok];best[ok]=dist[ok]
            if best.max()>.12**2:raise AssertionError('Element exceeds footprint by '+str(math.sqrt(best.max()))+' in '+g)
            xyz[ch,:2]=project
        mesh=bpy.data.meshes.new('交通银行 · '+g);mesh.from_pydata(xyz.tolist(),[],faces);mesh.materials.append(m)
        if any(u is not None for u in uvs):
            uvset=mesh.uv_layers.new(name='Architectural UV')
            for f,uv in zip(mesh.polygons,uvs):
                if uv:
                    for i,v in zip(f.loop_indices,uv):uvset.data[i].uv=v
        for f,flag in zip(mesh.polygons,smooth):f.use_smooth=flag
        if len(ch):
            mesh.update()
            bm=bmesh.new()
            bm.from_mesh(mesh)
            bmesh.ops.dissolve_degenerate(bm, edges=list(bm.edges), dist=1e-6)
            collapsed=[face for face in bm.faces if face.calc_area()<1e-10]
            if collapsed:
                bmesh.ops.delete(bm, geom=collapsed, context='FACES')
            bm.to_mesh(mesh)
            bm.free()
        mesh.update();ob=bpy.data.objects.new('交行 · '+g+' / '+m.name.split(' · ')[-1],mesh);coll.objects.link(ob);ob.parent=root
    root['column_s_m']=json.dumps(col_stations);root['clock_center_blender_xy_m']=json.dumps(tuple(center)[:2]);root['clock_face_center_z_m']=51.99
    print('BANK_NATIVE',len(vb),'material groups',sum(len(v[1]) for v in vb.values()),'faces; foot',len(site),'height',59.82,'clock centre',tuple(center),flush=True)
LOGOTYPE='c-m!MTe>x;3Y^e-@O~LfzRZ6bhpGbXo%8S~w#&8^5D^OZKmYtQ%BsJ5Zu$3T<vOgqo0a?B$I5fCJW)Ri%cEGiU6woAwEZco{b*LM>Sx?v-B<0`w(_njTl>Avr#xPp<!z>wr@z}!*0<WS@=$%NuUzr&)Ho~O?JA@F*0(D9Ici@xwyE;Wah^TUezD9kY>w^Bf^t*2=lIXA`Q39+-`VH6sBc|mj6pPEdEKq{_N{e9t7iSLtuc3&Ro};_exvO4zj*f~&393m<7}eC;uuuF(WZ;e2lf4s?|gSom2c2<l!^M$R0d7@`jpFS)BIh~s_Na&@?g24ebsm_>Wk)eO48wOmQ_FZqY3(7TWw~2bYT6uDW7XC^@;kac@@xkYRm(DPK}5CP&TaGQGRn=)8~cp)cq;z-C?r2iqj4K7w;eM7SW;BXm8^||IQ20XElv;u-?}T+pk<-tL&_w!C#h3uC*zdyxsblPKUNpUMcf)x%?NDt7OmkJEvs(puJ@29Q1ire|OBw)&<JGmg{}vY@l;}-(5}XsDVB%Zw>S9^~tu&9@gFJT02<pYp4vFSyOAL_TXdRSVwDd?wj<~T=qskYpRUz?(*ujez(?FSNW!lZOGxe`fg!abg1jqlh;@4dY)WsXJHIyr+&zKzS}=#^|>JbMe|za=>f>kmi|1QYfaw*okO1#)cf42LwxSHf9lyrbhsmR?7sWyv4Za&?-TDH$wU8^*<NFYZi)7zyf)Mo(wQ9pDXtH(k4SFMM7`Gg*&St<H|z_oro5f@^rY`8XBs_^_5$+aIPbvI<GjP#KbLLx_?FS9c(<{xZxJ2VMR_J2u8*^^Ui?y@uJh54^K^3zBlj1ZXv*`6J*a)k*eiVxIt%?vw{)B1b)AX+Z<nqBPcLO)RLHz-Tq<*HSLGGsAER(xY?WKAonartnz|~ZP3L#}*|8o+-(0gQQ-;Z-(W!6CP<cQPsGpC1>(WuwnVtJiQ~%UgnpX!ew63k6p1QYVzS7S&o*sJJ#yPS)z?Zc+uZcG2OqFZMK$MHhptIhcp!1nG-<5oNdHK6D_GK&I*n`HTZlU~G8RNfIZMfc-$}RSzF}Y9CmKalelgiZXTVrV4m(?frq?hXsU1VkICC!Dp&iheW<D@RyY6G3WhUha>uljiEPWm`cId|tN%k!!Y^yEAmCv@*T>StnK*qSeRH@C(K8JJsh?>F`x%~5;D829acgSuC8GN>CRZ)25Lro2%nSh?kxhxS&<Hf2eB?x4-n)MxLpk65`SO-#sgA0OO{y-ZqZPao9DL*FH@CAYJT*uRYC?LXzN?{Xb2^~pU;vO3mBhF1%lEz0ZBL3AEF_X{hZ*pHlUSM8xQT|PPHU7S{^ciMthyY8ItZt5R=(f%?9?cwV6w3GWQOSV})TFXPaOSHv4ek23bAxCo9xdyeSI`ryMpB?+-(YN~KK6O*)_}Kb>Hetuyw|MPk^$*)yd#Lq4W1ls)uUubUwz2AIdx*}xy>--SZ)nYS+ATWcbkRrSAstqEWv#nTdsRB5chbl88|FKGzNAC>l>2M5^lq8ird`%ol~=ZJmwN1|O#Rkg`TD!ihg!c4dS3gQ^}kWp7;r}LHl(wcM=!YtP1u3Ax{kuT;`@Xw-KKSocdz8%%-mPz9;7x4cAEFICdb3^8%tu39_!51&x`y1@;03B(z~Ps$GO^$v#04L+DI$)lFQg+`=N18?!Rioxw~%c+zYgRX&bChKj*xDMBB-;t(V(<Wt<<6>&dd-yM;VbpXI#$sJ=C#vh>E}I@12Du{GDL=*M}1z2j(IOxaYgysz&sPbQ~qFz=uB8V_VX%JsbV)C2eJL0fBwG9X*g`sBI$$-|!GmB;;*+Z#`RH21S1=j-Q6eQP{=>P%|wOX@E5Qy+hQZO(a~9y>SJ3-z$u1JskgUdHOl3+l<^x|jB(?-$fvQ3jo54-DF(8o$2f`^BtjKMe9>%vYAJB|Yr@K*plHSoSef2dcg7koC%=e#&0oljeiIh}m;b+0*yX5k3>`p;5+}+U19P(<vW1M0td5uYGwtJ?VRqtukQu?la$by#9<&nQhLar*x5*!I$a#CU`x$b{6S5sf%>Jo0JWm%_n6^`@4xljkETYol|<2Wus2&ipe!QsT1b$eoELgW~R}GQ9rH3ncBWvUq7^^X>U)?-N&H4o_w)#jq~Z04Wqeeuh$%9V=V8dWO;I5<NgxmrZVkejfZDUrw{GPrFrp8?X=>VI_S3IEIfzyR*i?}xT*S*zAQ5#)Au#G&q^m)nKtvz`Xf4bp1G>O%X1vRYX|tyUDiL=V--!P>x$^cb#WyF^zUuahxUMY;WDOio)WTT^*h#}+DPAe{q;6C&T*6SdFx1dyFND9c(<va`|4+5d&vguaPNn<xAcJ8?D=F#>sK<ii_2b%vxCd0%O36FAzt%bCYf2~tp)C(E(1$8B<Hp0qY!_0N#DraTqE2EtxP+%sLXR8$GmCt@GNQXj<Cb$qCbav)xL#y#ji!Xx@zt`?})!VPenhJbK3lNTv%~FviYvCQH>5fPmNrUK_BWR?~{JTUSD~9=&AYA-jI!Ir0t;_ZJa0ek-4~UiZ3c}wV_{nzj<jduyWc|)+ftq58GaQgnhS%?J;>CJh5hP*eynrlHbz#)Ze8|RrD>K^{&&oQ}%j}O=tYMpnI?Aur}+j_)eJ=9k{-(-qqRG+n?}7Pug1hTko{mH})5kfk*RAe=Kb|V_l8?cW(AmyqxFaDSz5kd+IB#%}sqM8kYKOvkN(Q8|?CIF2BU(-b$On+Ly3@tbD@eG1c2r=ddgr#>yq^9JP0S!hW{ou*h$(dh9Q5^U%L7Uz08U6}~1bKU+&>*~V<+dZ|!nF7NY148p%F*`tqlYi)YDzxG}2sYANc;n@tAx>t6QeDYDQX+Nl5exa+_!BRQTch-MN-mxrSy4t%><9>V^@{P-;mH%0`uKdqYU-Ha#d5+eZ%YE-^zn(9hG?acD@^#A(b8pGLthA>$3iq#7lc%o7NL%@-Y%V;5Ys}Q8G4~d}Xe+0$Lv&u{$-@jf%=A%kZ1R)an0xri2V+cGZYb|Z2l*u!GxGT!`dCCy#eihf9@^ou-{`w`o9*MX9rQD6FSa&2?XE+cS!aqvT_^e<+Qwc#a}OQ#Nk*Ua{rVcDd^+7~#-4`aVlMx*^Skr?<e2HtbemuCGWqTlFVh)T@iLul85dA2%<E+<-a2A!dY?L{FcuJH>U?j{J>t5Ijr2ua*%IOf^|te!XDj)U_^lIj?BPSUGVOV_!9L<=#>?}a>m|l3XH8!Fx&CT@nV<6hwE4UnG&!;Fm~7ne6&sJ<d6V%(KUW_4qE+71`H}(Y|0|x3uv@JEk@ckW^|_DqZ%c3Zx9-hzkgcg5J{;*%-`5IhLOz<A)6&)|y~mk)(qApQS^FJ&-j0>D?YU0t$5yO!rcQ2@XX(a9+0%a13gaD1{haUxnHk&TY-J|c4jG&Dhr8`s7}xN9N9PggK-rL9&U1~G`_t#LImfGa{j+nOdOt(Dly<V08LyPiud)e!Y~@qF*-vFWMLMlAZbCo2mAU__ANlS?L#_qc43$1}*^s2C^sSXo=vAW?eeWvs>>wLY<?`B0?cH@{4AJ^wd20;q)i?Twojx;sxwFtNRiA}p@O_74lMShuscdP*Qe}rIj_kZ+Tt;J7+2xQv9NF`XBg-G9es1$VSHw+hJgC>Xj56RhRmHx4wHMUqx3PK6wAm`xzRpt>e(WQ=h;%sK&*)(%7~M+v2aL8m^v0~R4_nIfk&HF0&BMLMWWK(7*j-1m-MH2y8;xU=Y&6EXBpd2ewppc3CH@xr4`uI_+d^L%9d_Eog*NJZ>muwf`bm1twczJ9tqZrcDF2cf_7nB|uJ+bSeJgvTQa_0AwU-=!{mhGTtK;%OdouXa!p5-j2s<RoE!)T^?CZ<F%l*am2KOMH@3c-`e&lcYtn2pZAbf($x!aaJ`#61gR`T`5ICb+ivR*yoJ1##x<Jwkkc}7#4+1|Upeu)im+w$I5J{jZo@?5X1vl3<AW9T^hw4#{ovUOzTqVlq`ur6k1p}bVSRu)bGK3FU3-HrAfr<JFbsrRhhQT8_Izk5Gu)79S2hOH=Wt9r$A?I??~zl$*_{%glwD+{Bddc}?x<DqxPm`(20=VV#+@C#kVf_X0cl#>n}<1FRT$NL``TXDK!Y>NM?T=nk2T<U!7>v{bMzkzdQ&Z}T9t-Z2;mt|oaR>#=7<}ygn^1e0N<K0*>U*ko2^>e;)E`OK2Yp;LB%Jp59H|c+B-~qBsz3TCFtWz)J?3r!Kqo*AaQ%=kTeC19WuISUoukW^3hMgR8MO=q}>y-Pa9Nz-|;cwY75~pN6Y@u&C`#Cksupw;>jw@Tii&0AUKT7}f!?`Q2p%}gQbMJrpY+25F##UZA`<&VTsN}WIO{PCkR!pDkPWC@+AuDqXM%S!wb!Pk4ZuZkg%7&G5J$ik~_P(arkBxIh|5k4CT`SiZPuAlc<n1y3=%@CT{a5lx-&MWF16#${j`cHM`?uchyBLFPevLsfj!GY$>aD+Q-)evJs;~dn%9}gub(T^4xn4htYoLECuSav8^(tk|>p4zu&+)4t&1-mhz3-kI>zY`Izh#|G)aG0E_?>i7mR*)cTjNhTWJ&LyjMuncW&Ft3qhj>eWBrr?k73nZgG0X1h)3U7zh<@{T-WZ;mp+uwpL(pfSFbaa+OHXL2b0yr1K60={;rgB#MYx8{&{Pkv80gm$#1Rl=Bu;Yl%6>e^Rh9Fz)M)!=Sx2Ji0|jvJ~Dtfh3ibl;^W=Heai6z+&4XLPQB_e9qx(sMod5Cb5QS<9<ijP;YYU3_{e(rpQF7Qe6ctA9G$=WLz7!mCoIagc(<slMcYMP;q}}vcE)O>AK3$1v$6-oQ`MJGY*%X^{e(_flB*Wq4Ozl?qMm+KZ%<#b_cPa{)uesW+pG7u?b*4;=Y4B`Q8!8_Ebb$sr^X;1vf6s})brkcwAasg{hMj^<}Mjquf5j3`jJjplvR&kYk%A^o~-9MJ(hZ(F4DX_W__OCJ|%6Nv3GgpnR~8@<kJs}agA3Fov^uIymHWC({AzlRbQEBC~xy@0FEch#1;Fu==1UN(b`e_kG?veaiW}k&ibbu-#z>D-TTH#tf{xT_5K-;m+d^5w3_AF7%aPfnA+?8eAH{`6Z$k<KhQVgyrVDIc}hQU@D%ny=!#35%KblFkM1|SCG2PUKZ9;-{wZgB>J#r%`_2jfu&vV;e(cbVSNh+-yF-84m|LuUo6C9iv|Zf?Li+10T&M?D($L3DpM&c?oqd9yr~fGj{p*txFUvnrpZ#NJ=kuo={m{SR<<>ssQvQ_VU9^dEe|w*mN9=vGzrAnvxA)CnKm8ML>3zPvZ~C6A^ZQJDezv#wSvhSUuh)58?d7v-tH<7F{Xbr`xA)n2a__To&fu?&e};aZo!?sJ%~$f=Tl<uA@3TI0@3V4A+3s)e^D#)y8}-l9y!Os_+fKXP=5k{1v+|C;&&oIUK5L&gp7oh~-)wL1bDAs8-rwG5<IKI!%6TsHIf}pIopa}S=bAZM>dZ;(Yn11cNyNLed{dX2SutLjypa41>IC^b`+a5KmlgY?Y`=1Rm)MU_Iogan{!`X?=F@4@_e#b6*Zx!fwu$m;BjrSAK>3}P)}7*p)H5ezg;{^|3^I2~yJG6BCx7N{PtH|evc2!))Ayj2vB>K&R_VI>Vx3;kwdw8Q=ZSuvZ9lb#>bt7<xH)Y?kB#bFulBN^)qbXZ<ztXvk$AJHr#yK3TV6kRzW&K~9|P;<4_ABnWYmxRHttJVkLDiVpZnG8{NCR9y&ulY`|oLk&7--C{_Dy49_3Ft<YBM=pK|qnp3I!S{*<F1#;T%B8(uo?XfL=b-`Jbxp-jrJd(P8iem1APUFkRWdE1lu+uyr)JY96<>rg-A>6}a5uGoRzmCx<czLj4N`BT9=`5dG-4$mF(ogV68`G@6CkbnDdFOxhl7slm;IWjIk_t}~AQpc+OZLgmzTfM(|MR~q9<lXhTwA^cC=Qypj_tlt7@`e7f<Me<19O^pZF2t|uyxZZMnuqcrzvZEBm#<Q^B7V>LHJo>(zt5|sZE(3yDNb~018d(={qp)ebInUzRQt}AZLEIer`n=(O&Jg$^{#m2vZr&I_@#Y{J{Ig>b;;k=gt?+muMtD89I-~<to)))czgQd=%ZGAN9D<KV;-W~tE{*~W4!*d&n6pBzNy0fi?r&6d{@3+;arqARM|#(K!x*CE}QHz<%|@{vwV+*wu-l@HS$Ed;&)yTpUhDn8GYA^7u$B4cxE#VYT!f6#Mqff*-OUDdLJ1}?ZONzU#y=Sc__V64!z7cg8Z~?z40{0O`I3Ra>#E<TTbza&iK?(-Wg+F!qs&8%#V-1m5AeX<-Ew}ta^>D_S|>aPxy7~&hv7Y-6)@JqyDKr&XvAj*?U*?;r^xEu|`{0vO%0%l&K%&KPQgvioc!uUt{j{d&nQ&X%ot?JG8Dj-+@@$6)#}h*c>@8VmO6i>q9xYUS@n*<(+Y#K3+_x59O$y>{BtvPVApBJe~M_&nG1=9oP(e_{WC!Yrp;*zxi9g{X0KnzExT`_BHzm@_~Lt1pE+Jhp7Ir&~1K3a+|R&bfc>+O<Sq=XKT)mS;nQ_f3~NYNo%`}Der!MW&)TNv;mrJYa(OX-4vwp#Kh26tsTUTpSCQF61EYU?O-a+G@J>qjor2&lQ<*HYCltHMroV0t$W*!j6!CR+PT@(n^DLJV>~f&-Zq{6GyP#(fvr3fWaFE$*H)(~4?DjaOKtU-up6IE6`4h2hjp{jY}+@B)eHf%E3p-TeOOL_r62?hvVw$IN;nb&0)TCTWV3c494H6Ufp#Dss0Z>v-9wxKX~0r}IKUi&8iGlSP&<y$IKDuA!6glmM_3s!cN}xEeIrZ`7y`^HY%O3rj_O#7aMd8(445*OI8-9Sv4qDW1dPxxLcU-v;V*#6{1|428LL#CAKk!Qb(Mi&3Jrt^O7d3)`a?hs0k$6(xWLN4DlpZL2R;HJ2pEOZLT`l6G1cTJI04~$5P3ivehjhFyyQ~Ea>3I3$vsS$)K5#Cp&4vrSZY6a^+LtM<bc{WL4~kdJ8W?<tDugtHDN1<X^ZU+G7X`oR9id9H3S=y4bg^dL%5-);pT@M0q$?(NrTyjV;jsXm?#L1z$Axx22&5mIJhxk%D^0e3c_&?W)56WP+`~#pe|s3!Gy<Fj;$TrIF9Ntzi>>4>johNZ0S%nFgFq6fJug<5sqbWOJbXc3ll04>Iv>ixDc^@VmpOtgsliB08BWTLD;fzB!pWBZYsFPafHKmhiw|i2Dq|tgn?O%qa;k_i$#xBZ_D2JVf&Q*vz2fBfSSQ}gCn2qQ})l=g?9hp5Nz7~heIF^=s3Wd7XRTOh=d&+ZjqFO!ypoSkd%YNvT5!gl7386|8U4hG7yq<I#rIfgVKT4f!cxIf#NZaz#)$$MjWjBfNrvO#t|erVk3kD9?3i1ID&*8C~zb(cHMzsJi*Ztsgh8o-FVWCC*63`jVDN_>>i1O#<P~j6(l|)Nva!Hx^V@`PykzF)4+z?H&mmwGp=;cyS0|a7i=+rTzBJ3H@<Y^3$~zce8KjNt*KwnMExP*6Umg_IMa<YIK1Le+%Gh)sa)d>l0}g`icMh{XNGYG;O$|Y8OE7Wp_;9o@nr~;WSkksnPHqkD%mj34CBl&&LC}U7-z7ZA#H3JXK*CP5gIUXq@f}8Xc%XZriZjW9J_~c2B~_0s1M`Jz@C6j0lNaW1?~&h4m$(32J8*k9E>x=ID?c7Y?TN%4EOq5OXCax`NKGa!#9!|u!#bgkHioJB(O;WoDV=hHdQ$G;lv-?{i{E0sYthgJ0Gxfz|9dBKnMfybh!4B$^p1J(jbtsfe->9=SU%eyMGv8hOHMs&xdgZNB&`4LFfY^fN`<WVW+dL&bWfK13=9YqL{`Nq#7YSfYhRCTtS)yLKz5`0G^I;0YW*`kr&p|xB_Pa0wJ?u_q3MA6(j~BSpdNmB>EtU00AL@*{5-3c5JiO&bTs-D+s(y;|dZ@5k#8C6(lJk*$9CcB<dj0grp<{V~`94AU6Qq6T3FHZS33JxUC(wZtUIIyp1OShQr|x(7c^??Vq(<*x{|6@x)HmKLE)Aq@T7{rf~$x5lEImQW}B?(>Q_zRs{V4$VS2|l5+vbMnW*0>Hx39(GEa65`FE&@q_aO$-QvK1DtOsPWxx=j3WT(&kO6q%nRcP0_gyRFXIRT8p}8W;6A|Va8Lm7y^JFOki$u_j3di9f&@7P1eWn*89$cs1AudY!U1N7(_<Mw5I{h(+cJJ2kOI&GK<WUDFXIOs0Z0yja{zz?fZyRf0f-#V0|X|7F+oTMP=#e2LFfW*281&J9RQSI8Aq0J1a6pR904>0ZV7~S7VIe)RIsREQo*KzQAMlD+QF`ZVPzZv`~z?ez&8L3fy)C>5kN=a`T_hLuyZ>(**|M%908<Y8Ap%?2nhQ+u+yxaaRjcEWgLMEX&FbBaRjcGWgLO~WnCC_u;|RBGmdQI$Tp53rC}RK;D$nK#5RrquCOaiKWk?k*~XD=96|U4X%a%YBS~T#Pmmz78>~cYX*}7+696H$@njoM5M<fLlWjcN#uKxnf6C$7#uY&5w{ZpG6hI)haRqLeZCt@M1be{pw06c5p=#}n`NO3I+qi;Yj-AJTxV!+Mi9KPYT1(>!k}S4y#m;Cy04;=1+{PEUbGGqiFW9rz()a>+2d*?gsA$9Hh0zPE7iKT)UK+mE4yLd1WgB0%@x@MkKZJRdy|s-q+c;xqNBd_jjWgRggUdE>p#(0N0C+^0Fu<5`oy5K{r(sW<L2bOj^%S^H;uvoLZ&rrcG434W4gemf!t}P5#vM4DguOq;A6)Msq??^Vf4KDG7=KQKoo;Q7KLAx9<By$nf5PY?q=ai5j&aCNKR-Z4aD~M&{s3kI*A}j^0F3$&d4tO<j&TSVSDXRs-&z`naCyZs{@{|2WBkG8J_t<VA_zFb&crdn+8KY~Pyqm2cMQM<b8Oul;}6^`2!G)k5M22I_ZZwYfcYNd4_q$C_=7MPV8F-t1Nb&v8E|a~F$jkT95QgI!6^l2$iW!}hZLSttR;OH$2bJH31HvHI0UG$oydQ<QV8L*b8(=-iN=mJ#viy_uJH%%Ib3mcZS5e82iP*)GJuQ&Dh?MAAk=_V!*v5!7ogT~2f;-JcNg3{a0$WP1-BktKX3)%`WL{p;g*xf<Qiw-<ih1NxV-2ZXY4HhgA)(nX<S?chZq3X2<QRK3}+u4W^kYZqz*?QE|0qOIU)T3Q1NS=0lelKXRdJuR|Q?;jGd_M%w|0rUjXC3#+Pe+LAVVtAfzn7rDG@fpHBJ+xFN{`$pCQhAdvw{AlEp9%df7j99&R@02~r0<cmXU%Qem*o#P&y5UnLnkT^o(42eS|PLVi9;v7j&9fEb2he@6$ah&9Nk_SqjD0!shnUaS}o+^2)#JQ5W5p)J2(r5p{8#r9jSyXVmB-ESv6imvYx2QCpS@8x=nF2XgCSWilgRpMI3o9H@cCy7gIByaYPB6Hfg_Xh8f@5dFxl@oT`ybxI;S+(z%3Gw$;Q1J1!wHl(B+*?(+%G}FME&v#CSraG_9cp#uwvqU3r?d%92cBN8Rz9iWd%o4!hnfQE{msdyn$0G?^P){mlhmM3r?oQxDxnDbU0z3#Do@{Pl-xZG^7&sO1LHQqYQe&lV|_IJ2<Eo`l%{?ZUv`RIr;2=cne3?f-@_z>I9_nb{9fQ%N5No{RD6nKmsbA$(3FOx)tbGpksla1-cgGTaa@B@6f$K{{kHh^f1uHKpz9043Gi38R%!IO<#c&(Ahw51KkbuH_+igj{{u}^f}P!K(7Pc4)i<F@j%Z5T@Um<(D^{`Lmm3cpyvbcKmzE5pcjH}2>K!Dh@dB;PQ3#epgV&82s$L_k)TV0J_$M{=#`*bf++)ZOVBSt#{@kSbWPAVLFWX$6Le3|KS2itJrs0N&__Wh1-%q>Q_xRQAp!JL&{0881zi>NRnS>MZw1{I^jFYfL5~Gp7W7%rX+f_A-4^g$RQg2eoQ3P6!go>Oyr}SARHDD(zo>9v*ncRQaAH(~%HhVS@MBc^vkB}YdYow%aAwp-4-;KX@-g8JdYR~EqMwP5CVHCaY69o!D~D&J5~U8`Mul^u62K1kMumT)!ogAD;izzNRQNb5oE()-V7NId{2UdIjtWmlrAHpVjtXZ-g}0-^-BIE1sBm~xcswdx9+j?YI6W%79+h5Z_&q8d9~GXDO3y8PAC-Q8ct0xK9~J(O3I|Aq2c*IUQt7gW6QsfmQsD-vboas$V*k1Hfl`<L7(C&U`q951{!hBB<OHQJOrB5_>G=6cufm1Fr9l4%oqya5D}5Y4MfQf=pbRj}7s^wd9HNBt{CLnM!b7f69!}*SB~DOIQkef!zEBk1AqqpS$R&ze_lweelPeU(Eq^Et8G1zVTDV1NV#znEwy+A9_6_%i@*zE<+}*-0%Aa;PN4Z^whg5PLK2JU^_k>P9mGFO(W;eW`Br|+xaDgHKGr|u_W~H|?pWyE#_vjI&=aWzA`(%$dyr6h8N#mseRxaTIC8vA%LHR_W|4;LWTb%t~Imp?K{NwB&9z8g48KR*VSRuF}Cpb|N@`TfcL9PpjC_gyZx5!^~4Wl1tHPzD7O{*D96({A`4)($B*A6Y7wO|D|zj%NpMA8p;M~f}f*+OpiF4Bvl%l*rub_?$^Ctu}<=FpjD^m{a<KN+7z_~588L@Mq&@Hx`?C9gkmMv4$%#yHje_&yJ+KKaJUvv?@R6j)fUKSoP9aTseP1T40YP|lSaHwBMQcZ{Zohn+LrK3_aF`N%m}>k3b(HFMl~j#+SX^O?ZCN7Sxj8W<fs20nZ)$m2GF21ml|2qkcA88E=7T6q3Bwi7;oj%fdwx{96=pAoECkrdF4fe{KdPIx#f__tvGb9U3ebo~MTZBlDSaDnbg1`F^>oT7h9Q7j7A@RW=o4TDUuq;cRSWnh#0oG4z`mj<WAKt?QBevQ5IOI?lNrzc1Pfh5WYJ_BD4rhzl{PlgyyF|>qSiEvty&la%~KAC1k>;nTuBul9bh&GY)IQrs@gCfrLKaUftb55VOz)!jhTNpJ8qt}e74A(M<9uSs+C>Z&Jj(z0l7!C&Y?O`Kyu2>NRyy%P(YD}6ToA@L|L8&D_I;9!$L!69BP4EKaxI{w0=MNjl2Su`L16zvYF}jXeoi5mgckI`5C+ohgQ79lALSeAIg2xD%QAbc>5oW*;;9%EiSVzN5qr^`fCH(Zit1Y%fj0sP?4vnF0K4pxFPbDHv)G#;VO?+Araf-N=Vo&@6BTz`E$}cdUm3`JfUtk=Iy?7K$Ejdoc!`O0o6s+f1c8>Z)q>N81VrGhCGw#)8X}o9`pK8Rs$c!G5FY23&YsHhITlvHo7Z>P`NEe?*#JjkpRz$e?)FaMC6<8zM#osdK#itgLFK)#xVqJX7h!=agig{7aVDljk(mc26{8Y1*WyEM$-+tF<L`3ol5f8ruG~yx3NQ$V4a)!Q96hy?Z*Xk}@M2w)0m7O*{hNNf>BSwf6DKg$7o}_rbN0er^9P#ubNs7itJV~+qh$>}E#-GUB6Okn$HX`;#$(oFQRoym<SQp1iZc;TNHbm+&O30{TJ~4jCr_Gj4SPR4s6-T7jx*jpqQ^pRdbXG(V`7|Pq$ft}Z@~K2jk-hYYD)OmCe39DVL{yPa8C&GW-#xm>FT6OT&^i%W6b=SZ2gDdXdhC%#Qm{n4ku7&b9fh%p*rQN0e<F}A;?CsC^oaAw6~}lpS58$l`Lp5}OXhFWSJlW>#n>@dK+`(%l~W^L%(c>e<tUHu`g$N;AWK{meiyCQgUkGu%zIAfRE$tEkC^B}jC7?WLw<!!DS8q%g^|vl@;N;IDT&-3k=4o>KaYGWH`7<u^fj%g9a5*5Xi64jZKf<SE}hcDs5GB$#Iz|P*X8A;OdvKb)Yf5?xk?w1?~FB*x7YbDP9w7XTGl`pq^9Ndh2(S#L;<;ZoYUgp3UokdKJs=aZ;1*Z$A)uL>#s=H$za+Zx7BPxOGNFb=b|c-Eo2j8+2E0IJl!MGHT48IBMjPBG<=2>uwTwrR3AZkmTs=p8gc)iHL1&%&`Vr(J6Fz)RYe$D%}6)_xQLVIdSF@+=`sRMkyL6yGt>($L7GirB|LMq5Dn3n-$kzIxNCNghA+R@U$J)Gn%x}-Ae<PrEVM1xG}Z~V=?t1Fe($@5Xx4&C)P6mwL}Uctb6muA^k3i-IQK2w2el1Xw-6-!tp(nLvlRxQDK8aB1kO)c!c`G}&+kPfpO^xn(S%{pY=IsSLV<iZL}6$~+#i7Dm|9g^C=v0U<HtNG*Ts=4#HErW!oCDofTq!|&0QIqXve69J_xRG<RwrGKtTkaE|3=-*%ewuI}mmXj!cNlDdfq0EAG040EYo5QrBJPq~P>jl;7evJr_7o9zt#kF+<yz@-EyApB%lSwNf1aBk7rm(GbS(i?QHS4L$&W(PKw%$p`I!{ymqhqVMT9Ql8Y$84(X6tYP3flvOQG3-{*~?4lrK7yarBOvRqjCvYWvuLpJ6QnU3H$2G0>0Q}C%Ub_DV-69>+QznSA5~kLFlayESXgb!?f0Hb&KxoCv5vs@E>jH05zc_wKwrLUmruyDr_?}w=)Yn)6)prEPlJU2}T{|o*UNZu%nHKd54MzXna&1b@Mhz$Hf?5{8^S7ek0yoT^r0a%KSQf(E=uY=Q-{`Md1pdaK9EGF56cJb)<xU3zM>o9(7Dso(f6+K-1z)1>*X7rV`cZbfV}A6vH=3h-0w3f!AAX_v7h)`q7s_#B1pZfF0wa{)BhpBj^?@VGC$|2J8d4r>;D(feE#%Pj`-p`h(rv2`L8QBl14pFH=RgxF&pj|jd`e`I?yYvrkg}4yKY1>1;ER;K94I5*KOZ<F-Etj>Bjtw&=13XhU-S`iQ6p#D11S}w=B#$k@BEnqa8sTs><B2`*}Q$68d>#`iApsvSV`+0V*yR@6@7s-0t)K}A4vHcV_|Di;szE=S@l9$`JLTE_%6{pP+QaQy$%eRZtE7R%emQv^?EJwyPkl&5?U*th}%*wa-g@Ag&P<y<t7J`OWC)9=L!_qLvx{b_N#o{M1?7X*L(4t<v@hd(GG+eaAKaH?7htVI=<<DD<Dv0%BmGQOgZnwj1fPko8AINru*OmOQsvi93AGlt$`cM--sSlE~;>5*KhC&1etPZ14pJ?<A@|1o<rOmKPJ4`2sD}Qr3p-#Zl?KzEGxvrP3a{d;y8~Hv&D>j4$Bd5e*c?e-8@UxM}2(M8mr&x^V8@`ex2Aheqjh{r~BvmMC_fiko5(>ukiR66e#IGja+%vU6?+-mk2$-*U0DR8Mi|4>F#X4lfSVZzbhwL*gU7MqyMJgT`BBd{3di@{3dMQ@GM%P2j6ev+VJ=EyK*zHqxp23)Cz2$a!>=|r`x3h=cjy1Ap&)C7IA&V_$lWxkbe0@yr1$X1NEnj#lZS0XE6|e@f#e>!|y!~^q(^P0^_G#K1cW|W3dF@Pxq1r+D{pVf%((Dqk;U(--!QH4qG7p@(Gwf<vg`O{>76pfP5-}1XLzg-~s7Vu7L*RZ;1)yZ_81EYMJ;zwmd`#>ek5*Mv$KO8Aw4sC0;OF5;e%!M&bhViReH+&A<rqX#`SGH|YgNkeI;kNI|xIn8AF)3fU<ykgk?bM2d#IP%fr&Vg1Q(pmr(nd#A;B&tja8?;Oc#qCb<<#C9e(!CPg5Eyr+*o7YjD;&cuCrtS_7^d>3TexiO&u7FRREvQZk*Q7O3nxx=$9A?s5C``su&rdYnPBWlvow}feFt^G{cM8^AIS9D;ozYr3)3aioF3PW+P6@v)IxwxuadS#|R-98}`)o14No~s6a8@nn0JP~$c_E&ZquxFv&K>arVTP5D?Wkcrjlla-u9wihpEZqnh<}OJ%{2xru4uiTD=R5aTx^bvXjnca-Ze*d{fVRE=%j6ikjg%?88~C*;5xE+1wA=3<!`n?3M<2&INqss#E}uL%dd~X>FVwQp`=A6;Dkp=9ce<^cqX*to3%Ptpp%s$?wDh(BT3}!Pa=sECM6st+(R=E)2&Dgzl;$`E8f6V>yAL7jP+jNjlGxi(~Nge5WV!*3(?vB-h5*zTeQ|q3T#O%H(M69ROU41CaiZpEuXt)iWwi5EcHu?1UgxW<$NM;nWzQeZ-I?H@g!s{o~{tfx+@fzTi}&-^EFVoKrHL-P2iP*&(#f@DiOiV5c>Y9HRThCWuch!iFjuAlBi||mkV*ty15(|sW`&fM+V%lGE9lGMvYeE!$0%uRS0PAhCm`a7Mi_mM?-UD4;P(JL`U<zB78LEbN4QkH07FDXyKv>2swd_&L?7|9YIbcwNTPPxwB>^SBNO*947JGj!X``GGz()an5}`K1`=B@X?MV=X*6!<D~8myf}L)qKiVK&=bOm=iC8jq4W?lPK-F`?&xr?70ny-CzUX7&X~W|?X%_lAb*^rqOwycY|cot!K^gD<MN_WufTD$<q52NjvB#sK7l{T0?;^tNatAe+ah*fe-)4jej)aQx*U%vID9NUBzc8g>svj)cZ7Q{JNsk?0Q+3tC%*?&IV=Tw#eipbY=8Did^|_(SbJJ5z{h(=0V&Y~6VGw>pZXQlLA|(K525y#=n3>YcHpEud-9QupVoD78a+iXi}-*2Wd(hmXnejm{k`E|*SpdMLfZTMfQb@vpI^AnBmTzpQ6l>}ch5o4&c)w|{3ope<Usxb*BE=pSHy?rzfpF9$Va%IyS?f&t6(aVLU#vCiXpKr<qX*tf^`jLBow{ZfBIegtICa#t;kh{90STcG8vRN5$lh?m7phomzL^3X}F}dG9k#@>zeN*|ClMk_rS63zeN^>O9+0Wz9x^5?Enkce>;&K!rzwvHbd)Ezeb<>eWl)Io&<ke{u}299l{+Wb%=6aJcEP3jTJkIa$z{X<-g7R?YJgFW`k#85D}-m2mN(3WI=fLMLsbnBcGU^!EB2gxf%JyEDb)L$kpJ}j*JZg_h#g6L>9)&;K&RO_4y}XV<{&?f5iaVA{zC{IdC3)n#%i-e4fl1$sCcEIUw7!Lf-d~6~cTD$TV^v)F<c13=}>spTo>iqo>CAmU_{Q*aLdf7n*0Nh!V&1Qnu&D@Lj!!IVgXH@72g`;cwmFJMlff%dwEo%zw$2%x}prjA#k|C`*Q8@r;`*P6w?umf`g5*(dX5*ym)njJJfQ<?s4!`ETOiagJ^Of_^8>kT;|38b0mFvEfr@+VBbW_<hEEe3G;x=LYlJ*-Op$)}LG*^fKdnd~fA%%d>ohJ?xRk6Hm(Ki5ws0^W@XZ>ZzXZqxaDJ$(C2YQ46yN{>E`K`-ho8`NUixK4msg<PE)?AijefqnqzBe<<I>7fw7e--vTy4>S9`dQwZ|2q7~_C_H2fz5E_P?v#VXryiL|d@7NPluyh`B0zUXUJ{>HWGL|qQyECqrp!lDwo+s$DQAg&GIQyto5wTr$e(6pMln}vMb;8~Ir_R}aCuJD($}wg(HAf`^s7Gk^*8sexo^>B{XBmv=>qKL%o)}A!pMv%{x+0rHGBTX-}$|vj4j#>nQbNNV#V<{J|XW5zw0;F&!8vkXUrX0V9M!Ax`2N(xl-e|$n+A&NH1oT1qJcDenXZSe>;D3zW9_GU-?_+eDR5yVcC*-VSGZXl24I4rl;+{5o!mSM|Kir9{F0HKSng_W=5C({xR~qJeQ15H8RQww!D#7#-|h6Wqg{EW5%ZzS!R5yk#9y2>W!>3ejV9j7#)AZszL@;)7O>TroTMNEHr$*s?QyHZG7tb9{W@YHKYWu_F(25TMp&GN!RgP_@>_5%7N1yNF|^&iDyLaobu!N-el&RD9Cv$Z;tQnpMGCC&iC8$-)2$}eQKQRry0+rHFEM!@~8(TSbu{Lo|Weu1BFN_u14?<`IN~`<_5On@9B5a1vzrc+T+uR+&w<k$ll8*=J654c_NdKPdjq@hyh*7+2hJ#2A}f#_#5)}YCc_mI+5=;GFOk#TYOLBT#;GG-*#mEv6re`z@e-`&ncW5%l>&DA<@r8U!WzYakgkVi!ud=ew)fU93yfY*UL+s%3P!tW<7t`9G3qk3La5+X|_Z8i=q-KkBmi12(lrS+sN-_7Gu)7{rQc*=iHeK$v!;;Qv5@<C9%Q$4Y`>3UB4k4Q~8te9)EA~oAN4?){qd6g;|o!nB-HBoJl4a{K=YRE3}^Z8(Oo^%)LDEn=&)A&k?`j>Ac^r=Wf3DdVC!kMOm5rZAD%tfBTb}$yR86@;795lADp=DXoFul>Hff;&=VVFXV6d7Hi&n%fF5+%t!@QBF!hilNHQGV(O>h30_vVrz&>jdlqHpFs;LLKlP0k8KzC0GGE6tK{+NSePSfa6M<gw+*A#sW$LMqs^_ShdR+0%;-hMjaauI(`=7j1^{Jdzz0o64RauZe>=Ipk(_nq-Ewg5u4>Yr7qeY37TBn5w#THJj5lON|1lBB+MEjv9TX_0wc`37>3T4i|q*~9N{ZxEXXxUotc^{nq{JgTVh33Nk)S~=f8m=mojf?;2m3<={R}ge%xq4<UE0~eXeAwZyw3nx=it^HRS;4eg&)QYRe#yJ47%zuc74>EDs-nD%US;H*m)NU;F=dyzWNN|OTn^o{nRccXZ~ttj6EFYDdI`m<XfY1|ips2&IEYxvWY#M^vXGVc<wM|LypI)0$Ua*UnK{Pll$p$)rmQ|jq#ZjONG#7`Rv#-8r}zBK<=bLri}7Itzv6S5k>)(chjYxC-XHF_M?(F09&caLw2Oo2d!IN^G}!Eqz%Wt!zCP4UG-a-|r&cTFsk{tpwfH1jtAdHtY<6BBs_+)<kJ*Lg)9LuMxc^Pu<`>T!hx)jm7B}<1&;O-%t75$j?@z@y$9rVv_xBa%+|^H~oZ<Svv~XpFD?1!5lwHPTYflkZ#d?|Is^~9Q{8f0~xGKua99O#3eOctn)H;zJE?uZ}anC7N1+&Wgr=mthE1xv;PewRL%{*~wTxE}Yrn_3)mu#+a^vFZ6p1Yn2?#)Mf^Rs$owES%S%w@b+u)io(y?KirY4CNuJpA!ZnctCIuWT&+sAfLflPyFsO_VwFB9MMOkH}&r6Y7sz%$J0(aeNZ(Kb#x?ZJ}l#iYa|xuVlu)%ZKvI>JtZEF2H8dqQ30^*N2*oPYYcQ@ZlWAQX^HCztaCd6}koBb3uUa0eBVP>j2dHygvA&n)xduTWB2YPdzKwn4@N1xhBWd`nXv@`I^O(@T;~YX645{18OlmYu~RyR2skEI-rUj_YP<w>-GS@OhAcm_uVO=iv6w@P(^>23#g*Kiw5+S8rK<kn&bXlJD`!Ccl&@S#spUqS!unzPJ$`+zUJ2FB7)Csby0yn+uwZ(pSkcd1r3Z>C-_|nn*Mq>Eqq4WULP7M?`&|s++Pg$+bR2SM(wypLHnGul?)yqn(}T3ZxQz>D9O`raNwN}qPmL%Z(2|b{m5o6bjNRH2!Y|f5o+Om%wIGcpXuwy2(=j5!U?qBeH8l2^;;m6fd0L);<zODUo;b=c=H6CMT=l%2=2|RFOE~a`PCEAf<LNR$v$+o#vktAkBs$P4XO|q&l5V{!l5<d%OkJl@Jv+wsB1Bli=9_Y=(yu$)_S(~=Z*_jw9hRUs@U(w3suZ_@r5cr_h0DlfzRC)%7LHn3JX>2caw!G+Ply~6`y-8lsW&o-a-}g-EyId{Vu!sv^Z}Z->WY)($7T~BG8QsF0?o3o(o>fu{C{OccBWW>3Nr6sDd{w@Y;|0ZWtlyw_iEZlP?+=F9abkv^VJ15V1ky(5)iv5n1G%A0qF(EMz{KifrvuL5g{c8n=K9r^mbfL-Y_SboGZSdQM-RYNDL7-$T)IaxO3}Z$+t(l^UsD;g~c!b^5uAMB~scCH#~~sOv6t)yjvr<hZ}`?lf`HF7INNkDT(eUUBj+6kk9$Zg5ee`{!<!kf4?qq-b)y>ZR)Dm-mWawW3Z>+z8`qj`PwCorL?{86zT>V8ilGTU<-yE#CDpE`|D$%~Y}TmYI;#yyQmahOTZ=i}kdFnvM4rHS-oVneFm%QXKZb|Ni?w)KmCf'

if __name__ == "__main__":
    clear_old_bank()
    build_bank()
